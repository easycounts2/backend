// Seguridad de la web: política de contenido, lector de recibos sin terceros, fotos sin ubicación y cierre de sesión.
// Se lanza después de callejones.cjs (ver run.sh); usa las cuentas de Ana y Bruno que deja flow.cjs.
const { chromium, devices, BASE } = require('./lib.cjs');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};
const q = (sql) =>
  execSync('psql -h localhost -U postgres rest -At', { input: sql, env: { ...process.env, PGPASSWORD: 'postgres' } })
    .toString()
    .trim();
const button = (p, name) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
const sees = (p, t, timeout = 15000) =>
  p
    .getByText(t)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout })
    .then(
      () => true,
      () => false,
    );

(async () => {
  const b = await chromium.launch();
  /** Un dispositivo, con lo que pide a internet y lo que la política de contenido le bloquea. */
  async function device() {
    const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    const p = await ctx.newPage();
    p.blocked = [];
    p.hosts = new Set();
    p.logout = [];
    ctx.on('request', (r) => {
      const u = new URL(r.url());
      if (/^https?:/.test(u.protocol)) p.hosts.add(u.host);
      if (u.pathname.endsWith('/logout')) p.logout.push(u.searchParams.get('scope'));
    });
    p.on('console', (m) => /Content Security Policy/i.test(m.text()) && p.blocked.push(m.text().slice(0, 200)));
    p.on('pageerror', (e) => p.blocked.push(e.message));
    await p.goto(BASE + '/acceso');
    await p.getByLabel('Correo').first().fill('ana@prueba.es');
    await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
    await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
    await p.waitForURL((u) => !u.pathname.includes('acceso'));
    return p;
  }
  const phone = await device();

  console.log('\n== Política de contenido');
  const injected = await phone.evaluate(async () => {
    const s = document.createElement('script');
    s.textContent = 'window.colado = 1';
    document.head.appendChild(s);
    const out = await fetch('https://ejemplo.invalid/robo').then(
      () => 'sale',
      () => 'bloqueado',
    );
    return { ran: Boolean(window.colado), out };
  });
  check(!injected.ran && injected.out === 'bloqueado', 'un guion colado no se ejecuta ni puede mandar datos fuera');
  check(phone.blocked.length >= 2, 'y lo bloquea la política, no la casualidad');
  phone.blocked = [];

  console.log('\n== Recibo');
  const anaId = q(`select id from auth.users where email = 'ana@prueba.es'`);
  const g = q(`set request.jwt.claim.sub = '${anaId}'; select public.crear_grupo('Seguro', 'pareja', 'EUR', false)`)
    .match(/[0-9a-f-]{36}/g)
    .at(-1);
  // Un tique dibujado, con una ubicación inventada dentro, como las fotos de un móvil.
  const drawer = await b.newPage();
  const ticket = Buffer.from(
    await drawer.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 700;
      c.height = 600;
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, 700, 600);
      x.fillStyle = '#000';
      x.font = '40px monospace';
      ['FRUTERIA LOLA', '', 'MANZANAS      4,50', 'PAN           1,20', '', 'TOTAL        5,70'].forEach((l, i) =>
        x.fillText(l, 60, 90 + i * 70),
      );
      return c.toDataURL('image/jpeg', 0.95).split(',')[1];
    }),
    'base64',
  );
  const secret = Buffer.from('Exif\0\0II*\0UBICACION-SECRETA');
  const photo = Buffer.concat([
    ticket.subarray(0, 2),
    Buffer.from([0xff, 0xe1, 0, secret.length + 2]),
    secret,
    ticket.subarray(2),
  ]);
  const uploads = [];
  await phone.context().route('**/storage/v1/object/receipts/**', (r) => {
    uploads.push(r.request().postDataBuffer());
    return r.fulfill({ status: 200, json: { Key: 'x', path: 'x' }, headers: { 'access-control-allow-origin': '*' } });
  });
  await phone.goto(`${BASE}/grupos/${g}/gasto/nuevo`);
  await phone.waitForTimeout(800);
  const [chooser] = await Promise.all([phone.waitForEvent('filechooser'), button(phone, 'Leer un tique').click()]);
  await chooser.setFiles({ name: 'tique.jpg', mimeType: 'image/jpeg', buffer: photo });
  const amount = phone.getByLabel('Importe').filter({ visible: true }).first();
  await phone
    .waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === '5,70'), null, {
      timeout: 60000,
    })
    .catch(() => undefined);
  check((await amount.inputValue()) === '5,70', `lee el total del tique (${await amount.inputValue()})`);
  const outside = [...phone.hosts].filter((h) => !h.startsWith('localhost') && h !== 'ejemplo.invalid');
  check(!outside.length, `sin pedir nada a terceros ${outside}`);
  await phone.getByLabel('Concepto').filter({ visible: true }).first().fill('Fruta');
  await button(phone, 'Guardar gasto').click();
  await phone.waitForURL((u) => u.pathname.endsWith(g));
  const sent = uploads[0] ?? Buffer.alloc(0);
  check(sent.length > 1000 && photo.includes('UBICACION-SECRETA'), 'la foto se sube');
  check(!sent.includes('UBICACION-SECRETA'), 'sin la ubicación que llevaba dentro');
  check(!phone.blocked.length, `la política no estorba a la app ${phone.blocked[0] ?? ''}`);

  console.log('\n== Cerrar sesión');
  const outbox = () => phone.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('outbox')).length);
  await phone.evaluate(
    ([id, group]) =>
      localStorage.setItem(
        `easycounts.outbox.v1.${id}`,
        JSON.stringify([
          { clientKey: 'k', input: { groupId: group, description: 'Secreto' }, queuedAt: '2026-12-23', failed: 'no' },
        ]),
      ),
    [anaId, g],
  );
  await phone.goto(`${BASE}/ajustes`);
  await button(phone, 'Cerrar sesión').click();
  check(await sees(phone, /1 gasto sin enviar/), 'con un gasto sin enviar, avisa antes de salir');
  if (process.env.SHOTS) await phone.screenshot({ path: `${process.env.SHOTS}/seguridad-sin-enviar.png` });
  check((await outbox()) === 1, 'y todavía no borra nada');
  await button(phone, 'Cerrar sesión').click();
  await phone.waitForURL(/bienvenida|acceso|\/$/);
  await phone.waitForTimeout(800);
  check((await outbox()) === 0, 'al salir no queda el gasto en el dispositivo');
  check(phone.logout.at(-1) === 'local', 'salir de un dispositivo no cierra los demás');

  const other = await device();
  await other.goto(`${BASE}/ajustes`);
  await other.context().setOffline(true);
  await button(other, 'Cerrar sesión en todos los dispositivos').click();
  check(await sees(other, /conexión/i), 'sin conexión, dice que no se ha podido salir de todos');
  await other.context().setOffline(false);
  await button(other, 'Cerrar sesión en todos los dispositivos').click();
  await other.waitForURL((u) => !u.pathname.includes('ajustes'));
  check(other.logout.at(-1) === 'global', 'con conexión, sale de todos');

  // Las cabeceras de Vercel no existen en local: solo se comprueba que están pedidas.
  const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, '../../vercel.json'), 'utf8'));
  const all = vercel.headers.find((h) => h.source === '/(.*)').headers.map((h) => h.key);
  check(all.includes('X-Content-Type-Options') && all.includes('X-Frame-Options'), 'vercel.json pide las cabeceras');

  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((err) => {
  console.log('FALLA paso interrumpido: ' + err.message);
  process.exit(1);
});

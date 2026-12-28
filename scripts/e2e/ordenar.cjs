// «Tus grupos» en el orden de cada persona: arrastrar por el asa, flechas, cambiar el nombre y volver al automático.
// Usa las cuentas de Ana y Bruno que deja flow.cjs.
const { chromium, devices, BASE, audit } = require('./lib.cjs');
const { execSync } = require('child_process');

const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};
const q = (sql) =>
  execSync('psql -h localhost -U postgres rest -At -v ON_ERROR_STOP=1', {
    input: sql,
    env: { ...process.env, PGPASSWORD: 'postgres' },
  })
    .toString()
    .trim();
const last = (out) => out.match(/[0-9a-f-]{36}/g).at(-1);
const visible = (l) => l.filter({ visible: true });
const button = (p, name) => visible(p.getByRole('button', { name, exact: true })).last();
const NAMES = ['Piso Orden', 'Viaje Orden', 'Pareja Orden'];

async function open(b, email, options = devices['iPhone 13']) {
  const ctx = await b.newContext({ ...options, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  ctx.setDefaultTimeout(12000);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(BASE + '/acceso');
  await p.getByLabel('Email').first().fill(email);
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.waitForURL((u) => !u.pathname.includes('acceso'));
  await button(p, 'Ordenar').waitFor();
  return p;
}
async function look(p, name) {
  await p.waitForTimeout(900);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ordenar-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}
/** Los grupos de esta prueba, de arriba abajo, tal como se ven. */
async function seen(p, names = NAMES) {
  await p.waitForTimeout(900);
  const at = [];
  for (const n of names) {
    const box = await visible(p.getByText(n, { exact: true }))
      .first()
      .boundingBox();
    at.push([n, box ? box.y : NaN]);
  }
  return at
    .sort((a, b) => a[1] - b[1])
    .map(([n]) => n.split(' ')[0])
    .join(' ');
}
const first = (p) => p.mouse.wheel(0, -5000);

(async () => {
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [anaId, brunoId] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const id = {};
  for (const [name, kind] of [
    ['Piso Orden', 'piso'],
    ['Viaje Orden', 'viaje'],
    ['Pareja Orden', 'pareja'],
  ]) {
    id[name] = last(
      q(`set request.jwt.claim.sub = '${anaId}'; select public.crear_grupo('${name}', '${kind}', 'EUR', false)`),
    );
    q(
      `insert into group_members (group_id, user_id, display_name, role) values ('${id[name]}', '${brunoId}', 'Bruno', 'member')`,
    );
  }

  const b = await chromium.launch();
  const ana = await open(b, 'ana@prueba.es');
  const start = await seen(ana);
  await look(ana, 'lista');
  await button(ana, 'Ordenar').click();
  await ana.getByText('Ordena tus grupos').waitFor();
  check((await seen(ana)) === start, 'al entrar a ordenar, los grupos están como en la lista');
  await look(ana, 'modo');

  // Flechas: el último de los tres sube un puesto.
  const [, , c] = start.split(' ');
  await button(ana, `Subir «${c} Orden»`).click();
  const up = await seen(ana);
  check(up.split(' ').indexOf(c) === 1, `la flecha sube un puesto (${start} → ${up})`);

  // Arrastrar: el primero de los tres baja hasta el sitio del tercero.
  const top = up.split(' ')[0];
  const grip = ana.getByTestId(`asa-${id[`${top} Orden`]}`);
  const target = ana.getByTestId(`asa-${id[`${up.split(' ')[2]} Orden`]}`);
  await grip.scrollIntoViewIfNeeded();
  const [g, d] = [await grip.boundingBox(), await target.boundingBox()];
  const x = g.x + g.width / 2;
  await ana.mouse.move(x, g.y + g.height / 2);
  await ana.mouse.down();
  await ana.mouse.move(x, (g.y + d.y) / 2 + g.height / 2, { steps: 8 });
  if (process.env.SHOTS) await ana.screenshot({ path: `${process.env.SHOTS}/ordenar-arrastrando.png` });
  await ana.mouse.move(x, d.y + d.height / 2, { steps: 8 });
  await ana.mouse.up();
  const dragged = await seen(ana);
  check(dragged.split(' ')[2] === top, `arrastrar por el asa lo deja donde se suelta (${up} → ${dragged})`);

  // Cambiar el nombre: vacío no vale, cancelar no cambia nada, guardar lo ven los dos.
  await button(ana, 'Cambiar el nombre de «Piso Orden»').click();
  const name = visible(ana.getByLabel('Nombre del grupo')).last();
  await name.fill('   ');
  await button(ana, 'Guardar nombre').click();
  await look(ana, 'nombre-vacio');
  check(q(`select name from groups where id = '${id['Piso Orden']}'`) === 'Piso Orden', 'un nombre vacío no se guarda');
  await button(ana, 'Cancelar').click();
  await button(ana, 'Cambiar el nombre de «Piso Orden»').click();
  await ana.route('**/rest/v1/groups**', (r) => (r.request().method() === 'PATCH' ? r.abort() : r.continue()));
  await visible(ana.getByLabel('Nombre del grupo')).last().fill('Casa Orden');
  await button(ana, 'Guardar nombre').click();
  await visible(ana.getByRole('alert')).first().waitFor();
  check(
    (await visible(ana.getByLabel('Nombre del grupo')).last().inputValue()) === 'Casa Orden',
    'si falla la red avisa y conserva lo escrito',
  );
  await ana.unroute('**/rest/v1/groups**');
  await button(ana, 'Guardar nombre').click();
  await visible(ana.getByText('Casa Orden', { exact: true }))
    .first()
    .waitFor();
  check(
    q(`select name from groups where id = '${id['Piso Orden']}'`) === 'Casa Orden',
    'el nombre nuevo queda guardado',
  );
  const renamed = NAMES.map((n) => n.replace('Piso', 'Casa'));
  const mine = await seen(ana, renamed);
  check(mine === dragged.replace('Piso', 'Casa'), 'cambiar el nombre no cambia el orden');

  await button(ana, 'Listo').click();
  await button(ana, 'Ordenar').waitFor();
  check((await seen(ana, renamed)) === mine, 'la lista queda en el orden elegido');
  await ana.reload();
  await button(ana, 'Ordenar').waitFor();
  check((await seen(ana, renamed)) === mine, 'y sigue igual al volver a abrir la app');
  await first(ana);
  await look(ana, 'lista-ordenada');

  // Bruno no administra: puede ordenar lo suyo, no cambiar nombres. Y el orden de Ana no le llega.
  const bruno = await open(b, 'bruno@prueba.es', { viewport: { width: 320, height: 640 }, colorScheme: 'dark' });
  check((await seen(bruno, renamed)) === start.replace('Piso', 'Casa'), 'el orden de Ana no cambia la lista de Bruno');
  await button(bruno, 'Ordenar').click();
  await bruno.getByText('Ordena tus grupos').waitFor();
  check(
    (await bruno.getByRole('button', { name: /^Cambiar el nombre de «(Casa|Viaje|Pareja) Orden»/ }).count()) === 0,
    'quien no administra no ve cambiar el nombre',
  );
  await look(bruno, 'oscuro-320');

  await button(ana, 'Ordenar').click();
  await button(ana, 'Volver al orden automático').click();
  check(
    (await seen(ana, renamed)) === start.replace('Piso', 'Casa'),
    'volver al automático recupera el orden de antes',
  );

  const wide = await open(b, 'ana@prueba.es', { viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce' });
  await look(wide, 'escritorio-lista');
  await button(wide, 'Ordenar').click();
  await look(wide, 'escritorio-modo');

  for (const p of [ana, bruno, wide]) check(!p.errors.length, `sin errores de página ${p.errors.join(' | ')}`);
  q(`update groups set archived_at = now() where id in (${Object.values(id).map((x) => `'${x}'`)})`);
  await b.close();
  if (fails.length) {
    console.log(`\n${fails.length} fallos`);
    process.exit(1);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

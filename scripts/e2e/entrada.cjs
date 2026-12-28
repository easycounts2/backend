// La entrada nueva: una persona recién registrada elige para qué, uno o varios, y sale con sus grupos justos aunque la
// red falle a mitad. Se lanza después de registro.cjs (ver run.sh).
const { adult, chromium, devices, BASE, audit } = require('./lib.cjs');
const { execSync } = require('child_process');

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
const box = (p, name) => p.getByRole('checkbox', { name, exact: true }).filter({ visible: true }).last();
const field = (p, name) => p.locator(`input[aria-label="${name}"]`).last();
const sees = (p, text) =>
  p
    .getByText(text)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 15000 })
    .then(
      () => true,
      () => false,
    );
const VISTAS = [
  ['movil', devices['iPhone 13']],
  ['estrecho', { viewport: { width: 320, height: 568 } }],
  ['ancho', { viewport: { width: 1280, height: 820 } }],
];

(async () => {
  const b = await chromium.launch();
  for (const [vista, device] of VISTAS) {
    console.log(`\n== ${vista}`);
    const email = `entrada-${vista}${Date.now()}@prueba.es`;
    const ctx = await b.newContext({ ...device, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const look = async (name) => {
      await p.waitForTimeout(900);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/entrada-${vista}-${name}.png` });
      const v = await audit(p);
      check(!v.length, `${name}: accesibilidad AA y sin barra horizontal ${v.length ? JSON.stringify(v) : ''}`);
    };
    const mios = () =>
      q(
        `select string_agg(g.kind || ':' || g.name, ',' order by g.created_at) from groups g join auth.users u on u.id = g.created_by where u.email = '${email}'`,
      );

    await p.goto(BASE + '/registro');
    await p.getByLabel('Nombre').first().fill('Ana');
    await p.getByLabel(/email/i).first().fill(email);
    await p
      .getByLabel(/contraseña/i)
      .first()
      .fill('Contrasena-segura-1');
    await adult(p).click();
    await button(p, 'Crear cuenta').click();
    await p.waitForURL(/primer-grupo/, { timeout: 30000 });

    // La película va encima: sin quitarla, lo que se mira es ella.
    await button(p, 'Saltar la película').click();
    await button(p, 'Saltar la película').waitFor({ state: 'detached' });
    check(await sees(p, 'Hola, Ana'), 'saluda por su nombre');
    const alto = (await button(p, 'Elige al menos una opción').boundingBox()).y;
    // En la pantalla más pequeña basta con que se vea que hay opciones; en las demás, todas.
    const ultima = await (vista === 'estrecho' ? box(p, 'Pareja') : button(p, 'Más opciones')).boundingBox();
    check(ultima.y + ultima.height <= alto, 'las opciones se ven sin desplazar');
    await look('para-que');
    await button(p, 'Más opciones').click();
    await box(p, 'Viaje').waitFor();
    await look('mas-opciones');
    await box(p, 'Piso').click();
    await box(p, 'Pareja').click();
    await look('dos-elegidos');
    await button(p, 'Continuar').click();
    await field(p, 'Pareja').fill('Nosotros');
    await look('nombres');

    // Con el primero creado, la red falla de las dos maneras: el segundo no llega, y después llega pero se pierde la
    // respuesta. Esta es la que duplicaba.
    let envios = 0;
    await ctx.route('**/rpc/crear_grupo', async (r) => {
      if (r.request().method() !== 'POST') return r.continue();
      envios += 1;
      if (envios === 3) await r.fetch();
      return envios === 2 || envios === 3 ? r.abort() : r.continue();
    });
    await button(p, 'Crear 2 grupos').click();
    check(await sees(p, /«Nosotros» está listo/), 'dice cuál se ha creado y cuál falta');
    check(mios() === 'pareja:Nosotros', 'de momento hay uno');
    const aviso = p
      .getByText(/Sin conexión con el servidor/)
      .filter({ visible: true })
      .last();
    const caja = await aviso.boundingBox();
    const boton = await button(p, 'Crear grupo').boundingBox();
    check(caja && caja.y >= 0 && caja.y + caja.height <= boton.y, 'el aviso del fallo se ve sin desplazar');
    check(await sees(p, '¿Cómo lo llamamos?'), 'y pregunta en singular por el que falta');
    await look('fallo');
    const perdida = p.waitForEvent('requestfailed', (r) => r.url().includes('crear_grupo'));
    await button(p, 'Crear grupo').click();
    await perdida;
    check(mios().split(',').length === 2, 'el segundo se ha creado, aunque la app no se ha enterado');
    check(await sees(p, /Sin conexión con el servidor/), 'y lo dice como un fallo más');
    await p.locator('input').filter({ visible: true }).last().fill('Calle Luna');
    await button(p, 'Crear grupo').click();
    check(await sees(p, 'Tus 2 grupos están listos'), 'al reintentar acaba');
    check(mios() === 'pareja:Nosotros,piso:Calle Luna', `y hay justo dos, con el último nombre (${mios()})`);
    check(envios === 4, `sin envíos de más (${envios})`);
    await look('listos');
    await button(p, 'Ver mis grupos').click();
    check((await sees(p, 'Nosotros')) && !/primer-grupo/.test(p.url()), 'entra en la lista, con los dos');
    await look('lista');
    check(!errors.length, `sin errores de página ${errors.join(' · ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLOS` : '\nENTRADA: TODO BIEN');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

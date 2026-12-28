// Banco conectado, de punta a punta y con el banco simulado: apagado no se nota; encendido se conecta, se comparte un
// cargo, no queda nada en la base y se desconecta. Corre el código de supabase/functions/banco contra la base local.
// Se lanza después de recurrente.cjs (ver run.sh); usa las cuentas de Ana y Bruno que deja flow.cjs.
const { chromium, devices, BASE, audit } = require('./lib.cjs');
const { execSync } = require('child_process');
const path = require('path');
const { pathToFileURL } = require('url');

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
const lit = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
/** Como PostgREST con la clave del servidor: filas en JSON. */
const rpc = (fn, ...args) =>
  JSON.parse(q(`select coalesce(json_agg(x), '[]') from public.${fn}(${args.map(lit).join(', ')}) x`));
const visible = (l) => l.filter({ visible: true });
const button = (p, name) => visible(p.getByRole('button', { name, exact: true })).last();
const sees = (p, t, timeout = 15000) =>
  visible(p.getByText(t))
    .first()
    .waitFor({ timeout })
    .then(
      () => true,
      () => false,
    );
const FUNCION = 'https://funcion.test/banco';

(async () => {
  const nucleo = await import(pathToFileURL(path.resolve('supabase/functions/banco/nucleo.ts')));
  const { simulado } = await import(pathToFileURL(path.resolve('supabase/functions/banco/proveedores/simulado.ts')));
  const manos = {
    clave: Buffer.alloc(32, 7).toString('base64'),
    vuelta: FUNCION,
    web: BASE,
    ahora: () => new Date(),
    proveedor: (id) => (id === 'simulado' ? proveedor : null),
    almacen: {
      ajustes: async () => rpc('banco_ajustes')[0],
      empezar: async (i) => rpc('banco_empezar', i.usuario, i.estado, i.banco, i.nombre, i.destino)[0],
      destino: async (e) => rpc('banco_destino', e)[0] ?? null,
      canjear: async (u, e) => rpc('banco_canjear', u, e)[0] ?? null,
      guardar: async (i) => void rpc('banco_guardar', i.usuario, i.permiso, i.proveedor, i.nombre, i.sobre, i.caduca),
      leer: async (u) => rpc('banco_leer', u)[0] ?? null,
      pedirLectura: async (u) => rpc('banco_pedir_lectura', u)[0],
      devolverLectura: async (u) => void rpc('banco_devolver_lectura', u),
      borrar: async (u, permiso) => void rpc('banco_borrar', u, permiso),
    },
  };

  const proveedor = simulado();
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  ctx.setDefaultTimeout(12000);
  const p = await ctx.newPage();
  const errors = [];
  const pedidas = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  await ctx.route('**/functions/v1/banco', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    const jwt = r.request().headers().authorization.split('.')[1];
    const cuerpo = r.request().postDataJSON();
    pedidas.push(cuerpo.accion);
    try {
      const json = await nucleo.atender(JSON.parse(Buffer.from(jwt, 'base64url')).sub, cuerpo, manos);
      return r.fulfill({ json, headers: cors });
    } catch (e) {
      const fallo = e.codigo ?? 'proveedor';
      if (!e.codigo) console.log('  (servidor)', e.message);
      return r.fulfill({ status: nucleo.ESTADO_HTTP[fallo], json: { fallo }, headers: cors });
    }
  });
  await ctx.route(`${FUNCION}**`, async (r) => {
    const a = await nucleo.volver(new URL(r.request().url()).searchParams, manos);
    return r.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(a)})</script>` });
  });
  const look = async (name) => {
    await p.waitForTimeout(900);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/banco-${name}.png` });
    const v = await audit(p);
    check(!v.length, `${name}: accesibilidad AA y sin barra horizontal ${v.length ? JSON.stringify(v) : ''}`);
  };

  await p.goto(BASE + '/acceso');
  await p.getByLabel('Email').first().fill('ana@prueba.es');
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.waitForURL((u) => !u.pathname.includes('acceso'));

  console.log('\n== Apagado');
  await p.goto(BASE + '/movimientos');
  check(await sees(p, 'Avísame cuando llegue mi banco'), 'sale la lista de espera, como hasta ahora');
  check((await button(p, 'Conectar mi banco').count()) === 0, 'no se ofrece conectar');
  const pestana = () => p.getByRole('tab', { name: 'Movimientos' }).count();
  check((await pestana()) === 0, '«Movimientos» no sale entre las pestañas');
  check(!pedidas.length, 'la app no llama a la función');

  // El recorrido abre la app muchas veces: el tope de la semana se prueba aparte, más abajo.
  q(`update private.bank_settings set provider = 'simulado', enabled = true, weekly_reads = 50`);
  try {
    console.log('\n== Conectar');
    await p.goto(BASE + '/movimientos');
    await button(p, 'Conectar mi banco').waitFor();
    check((await visible(p.getByText('Avísame cuando llegue mi banco')).count()) === 0, 'la lista de espera se va');
    check((await pestana()) === 1, 'y «Movimientos» aparece sin publicar otra versión');
    await look('intro');
    await button(p, 'Conectar mi banco').click();
    check(await sees(p, 'Banco simulado Uno'), 'salen los bancos');
    await visible(p.getByLabel('Buscar tu banco')).last().fill('DÓS');
    check(
      (await sees(p, 'Banco simulado Dos')) && (await visible(p.getByText('Banco simulado Uno')).count()) === 0,
      'el buscador no distingue tildes ni mayúsculas',
    );
    await visible(p.getByLabel('Buscar tu banco')).last().fill('');
    await look('elegir');
    await visible(p.getByText('Banco simulado Uno')).last().click();
    await p.waitForURL((u) => u.pathname === '/movimientos/vuelta');
    check(await sees(p, /Cuenta nómina \(simulada\) ·· 1111/), 'vuelve y enseña las cuentas, solo con 4 cifras');
    check(await button(p, 'Dar acceso de solo lectura').isDisabled(), 'ninguna cuenta viene marcada');
    await look('cuentas');
    // Cerrar aquí dejaba un permiso en vigor que nadie veía.
    await p.goto(BASE + '/movimientos');
    check(await sees(p, 'Ya diste permiso a Banco simulado Uno'), 'si se cierra antes de elegir, el permiso se ve');
    await look('retomar');
    await button(p, 'Elegir cuentas').click();
    check(await sees(p, /Cuenta nómina \(simulada\) ·· 1111/), 'y se retoma sin volver al banco');
    await visible(p.getByRole('checkbox', { name: /Cuenta nómina/ }))
      .last()
      .click();
    await button(p, 'Dar acceso de solo lectura').click();
    check(await sees(p, 'Conectado a Banco simulado Uno'), 'queda conectado');
    check((await visible(p.getByText(/MODO DEMO/)).count()) === 0, 'no dice que sea una demostración');
    check(await sees(p, /Supermercado simulado/i), 'salen los movimientos');
    await look('bandeja');

    console.log('\n== Lo que queda en el servidor');
    const guardado = q('select row_to_json(c) from private.bank_connections c');
    check(!/n[oó]mina|1111|sesion-uno|SUPERMERCADO/i.test(guardado), 'el permiso está cifrado y no hay movimientos');
    check(q('select count(*) from private.bank_pending') === '0', 'la ida y vuelta se ha gastado');

    console.log('\n== Compartir');
    const antes = q('select count(*) from expenses');
    await visible(p.getByRole('button', { name: /^Compartir\. Supermercado simulado/i }))
      .first()
      .click();
    check(await sees(p, 'Esto es lo que verá el grupo'), 'se ve lo que verá el grupo antes de compartir');
    check(q('select count(*) from expenses') === antes, 'nada se comparte sin confirmarlo');
    const lecturas = pedidas.filter((x) => x === 'movimientos').length;
    check(lecturas <= 2, `cambiar de pantalla no gasta lecturas del banco (${lecturas})`);
    await look('compartir');
    const mios = () =>
      q(`select count(*) from expenses where description = 'Supermercado simulado' and deleted_at is null`);
    const comparte = async () => {
      await visible(p.getByRole('radio', { name: 'Casa', exact: true }))
        .last()
        .click();
      await button(p, 'Compartir con el grupo').click();
    };
    await comparte();
    check((await sees(p, 'Compartido.')) && mios() === '1', 'al confirmar se apunta un gasto');
    // Como en otro móvil: el dispositivo no recuerda lo que ya compartió.
    await p.evaluate(() =>
      Object.keys(localStorage)
        .filter((k) => /bank.*inbox/.test(k))
        .forEach((k) => localStorage.removeItem(k)),
    );
    await p.goto(BASE + '/movimientos');
    await visible(p.getByRole('button', { name: /^Compartir\. Supermercado simulado/i }))
      .first()
      .click();
    await comparte();
    check(
      (await sees(p, 'Ya compartiste este movimiento.')) && mios() === '1',
      'el mismo cargo no se apunta dos veces',
    );

    console.log('\n== El tope de la semana');
    await p.goto(BASE + '/movimientos');
    await sees(p, /Supermercado simulado/i);
    q('update private.bank_settings set weekly_reads = (select count(*) from private.bank_reads)');
    await visible(p.getByText('Sincronizar')).last().click();
    check(
      await sees(p, /Esta semana ya hemos consultado tu banco/),
      'al llegar al tope lo dice, con lo que puede hacer',
    );
    check(await sees(p, /Supermercado simulado/i), 'y no se borra lo que ya se había leído');
    await look('tope');

    console.log('\n== Apagar con gente conectada, y desconectar');
    q('update private.bank_settings set enabled = false');
    await p.goto(BASE + '/movimientos');
    check(await sees(p, 'Desconectar banco'), 'apagado, sigue pudiendo desconectar');
    check((await pestana()) === 1, 'y la pestaña sigue ahí para quien tiene un banco conectado');
    await visible(p.getByText('Desconectar banco')).last().click();
    await button(p, 'Sí, desconectar').click();
    check(await sees(p, /Banco desconectado/), 'se desconecta');
    check(q('select count(*) from private.bank_connections') === '0', 'no queda permiso en el servidor');

    console.log('\n== Una vuelta que no vale');
    q('update private.bank_settings set enabled = true');
    await p.goto(BASE + '/movimientos/vuelta?estado=de-otra-persona&codigo=permiso-simulado');
    check(await sees(p, /Este permiso no se puede usar/), 'el enlace de otra persona no conecta nada');
    await p.goto(BASE + '/movimientos/vuelta?fallo=cancelado');
    check(await sees(p, /No se ha dado el permiso/), 'cancelar en el banco se explica');
    await look('cancelado');
  } finally {
    q(`update private.bank_settings set enabled = false, provider = null, weekly_reads = 1`);
  }
  check(!errors.length, `sin errores de página ${errors.join(' · ')}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLOS` : '\nBANCO: TODO BIEN');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  try {
    q(`update private.bank_settings set enabled = false, provider = null, weekly_reads = 1`);
  } catch {}
  process.exit(1);
});

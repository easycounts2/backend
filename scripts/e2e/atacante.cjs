// Ataques por HTTP, sin pasar por la app: sesiones falsas, tablas a mano, funciones internas, avalancha y pagos a la vez.
// Se lanza el último (ver run.sh): agota a propósito los límites de sus propias cuentas.
const crypto = require('crypto');
const { execSync } = require('child_process');
const API = 'http://localhost:3300';
const SECRET = 'una-clave-local-de-pruebas-de-32-caracteres!!';

const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};
const q = (sql) =>
  execSync('psql -h localhost -U postgres rest -At', { input: sql, env: { ...process.env, PGPASSWORD: 'postgres' } })
    .toString()
    .trim();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(sub, { secret = SECRET, exp = 3600, alg = 'HS256', role = 'authenticated' } = {}) {
  const body = `${b64({ alg, typ: 'JWT' })}.${b64({ aud: 'authenticated', role, sub, exp: Math.floor(Date.now() / 1000) + exp })}`;
  return `${body}.${alg === 'none' ? '' : crypto.createHmac('sha256', secret).update(body).digest('base64url')}`;
}
const call = (token, path, body, method = body ? 'POST' : 'GET') =>
  fetch(API + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      'cf-connecting-ip': '203.0.113.9',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
const person = (name) => {
  const id = crypto.randomUUID();
  q(
    `insert into auth.users (id, email, raw_user_meta_data) values ('${id}', '${id}@prueba.es', '{"display_name":"${name}","consent_version":"v1","terms_accepted":true,"adult_confirmed":true}')`,
  );
  return { id, t: jwt(id) };
};

(async () => {
  const [ana, bruno, malo] = [person('Ana'), person('Bruno'), person('Malo')];
  const g = await (await call(ana.t, '/rpc/crear_grupo', { p_name: 'Casa' })).json();
  const [{ id: a }] = await (await call(ana.t, `/group_members?group_id=eq.${g}&select=id`)).json();
  const b = q(
    `insert into group_members (group_id, user_id, display_name) values ('${g}', '${bruno.id}', 'Bruno') returning id`,
  ).split('\n')[0];
  const e = await (
    await call(ana.t, '/rpc/guardar_gasto', {
      p_group: g,
      p_description: 'Compra',
      p_amount_cents: 8000,
      p_payers: [{ member_id: a, amount_cents: 8000 }],
      p_shares: [{ member_id: b, amount_cents: 8000 }],
    })
  ).json();
  await call(bruno.t, '/rpc/decidir_gasto', { p_expense: e, p_accept: true });

  console.log('\n== Sesiones falsas');
  const status = async (t) => (await call(t, '/expenses?select=id')).status;
  check(
    (await status(jwt(ana.id, { secret: 'otra-clave-cualquiera-de-32-caracteres!!' }))) === 401,
    'firmada con otra clave: 401',
  );
  check((await status(jwt(ana.id, { exp: -60 }))) === 401, 'caducada: 401');
  check((await status(jwt(ana.id, { alg: 'none' }))) === 401, 'sin firma: 401');
  check((await call(null, '/expenses?select=id')).status === 401, 'sin sesión: 401');

  console.log('\n== Tablas a mano');
  const tables = q(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`).split(
    '\n',
  );
  const seen = [];
  const wrote = [];
  for (const t of tables) {
    const r = await call(malo.t, `/${t}?limit=5`);
    const rows = r.ok ? await r.json() : [];
    const own = rows.filter((x) => JSON.stringify(x).includes(malo.id));
    if (rows.length > own.length && t !== 'billing_config') seen.push(t);
    for (const [method, body] of [
      ['POST', {}],
      ['DELETE', undefined],
    ]) {
      // También la propia Ana: nadie escribe en una tabla saltándose las funciones.
      const w = await call(ana.t, `/${t}?${method === 'DELETE' ? 'limit=1' : ''}`, body, method);
      if (w.ok) wrote.push(`${method} ${t}`);
    }
  }
  check(!seen.length, `alguien de fuera no lee ninguna de las ${tables.length} tablas ${seen}`);
  check(!wrote.length, `nadie inserta ni borra a mano en ninguna ${wrote}`);
  const patch = await call(ana.t, `/expenses?id=eq.${e}`, { amount_cents: 1 }, 'PATCH');
  check(!patch.ok, `ni cambia un importe (${patch.status})`);

  console.log('\n== Funciones internas');
  for (const [fn, body] of [
    ['salud', {}],
    ['bandeja_tomar', {}],
    ['bandeja_retirar_recibo', { p_path: 'x' }],
    ['registrar_compra', { p_group: g, p_user: ana.id, p_until: '2030-01-01', p_source: 'store', p_product: 'x' }],
    ['borrar_grupo', { p_group: g }],
    ['tareas_diarias', {}],
  ]) {
    const r = await call(ana.t, `/rpc/${fn}`, body);
    check([401, 403, 404].includes(r.status), `${fn}: ${r.status}`);
  }

  console.log('\n== Pagos a la vez');
  const pay = (key, cents = 2675) =>
    call(bruno.t, '/rpc/registrar_liquidacion', {
      p_group: g,
      p_from: b,
      p_to: a,
      p_amount_cents: cents,
      p_client_key: key,
    });
  const key = crypto.randomUUID();
  const same = await Promise.all(Array.from({ length: 12 }, () => pay(key)));
  const paid = () => q(`select count(*) || ' de ' || sum(amount_cents) from settlements where group_id = '${g}'`);
  check(same.every((r) => r.ok) && paid() === '1 de 2675', `12 envíos simultáneos del mismo pago: ${paid()}`);
  await Promise.all(Array.from({ length: 10 }, () => pay(crypto.randomUUID(), 5325)));
  check(paid() === '2 de 8000', `10 pagos distintos a la vez no pasan de lo que se debe: ${paid()}`);
  const balances = await (await call(ana.t, '/rpc/saldos_grupo', { p_group: g })).json();
  check(
    balances.every((x) => x.net_cents === 0),
    'y los saldos quedan a cero',
  );

  console.log('\n== Avalancha');
  const flood = await Promise.all(
    Array.from({ length: 70 }, () => call(malo.t, '/rpc/crear_grupo', { p_name: 'Ruido' })),
  );
  const stopped = flood.filter((r) => r.status === 429);
  check(stopped.length >= 10, `70 grupos de golpe: ${stopped.length} rechazados con 429`);
  check(stopped[0]?.headers.get('retry-after') === '60', 'y dice cuándo volver');
  check(/Espera un momento/.test((await stopped[0]?.json())?.message ?? ''), 'con un mensaje que se entiende');
  check(
    (await call(ana.t, '/rpc/crear_grupo', { p_name: 'Otra casa' })).ok,
    'otra persona de la misma casa sigue pudiendo',
  );
  const read = await call(ana.t, '/expenses?select=id');
  check(read.headers.get('cache-control') === 'no-store', 'ninguna respuesta se guarda en cachés intermedias');

  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((err) => {
  console.log('FALLA paso interrumpido: ' + err.message);
  process.exit(1);
});

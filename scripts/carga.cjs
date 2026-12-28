/**
 * Cuánto aguanta la base con 1.000 cuentas, 400 grupos y 20.000 gastos inventados. Solo en local.
 *
 *   source scripts/e2e/preparar.sh && node scripts/carga.cjs
 *
 * Lanza las mismas peticiones que la app al abrir un grupo y al apuntar un gasto, por PostgREST y con los límites
 * encendidos. No mide la red, Supabase Auth, Storage ni la máquina de producción: sirve para comparar entre versiones
 * y para saber qué pieza se queda corta primero. Umbrales y lectura: docs/INFRAESTRUCTURA.md.
 */
const { execFile, execFileSync, spawn } = require('child_process');
const { promisify } = require('util');
const crypto = require('crypto');

const PG = 'postgresql://postgres:postgres@localhost:5432';
const PORT = 3301;
const REST = `http://localhost:${PORT}`;
const SECRET = 'una-clave-local-de-pruebas-de-32-caracteres!!';
const GRUPOS = 400;
const GASTOS = 50;
const SEGUNDOS = 5;

const psql = (base, ...args) =>
  execFileSync('psql', [`${PG}/${base}`, '-qAt', '-v', 'ON_ERROR_STOP=1', ...args], {
    encoding: 'utf8',
    env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning' },
  }).trim();
const uid = (i) => `00000000-0000-0000-0ca5-${String(i).padStart(12, '0')}`;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (i) => {
  const t = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role: 'authenticated', sub: uid(i), exp: 4102444800 })}`;
  return `${t}.${crypto.createHmac('sha256', SECRET).update(t).digest('base64url')}`;
};

const CUENTAS = `
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-0000-0ca5-' || lpad(i::text, 12, '0'))::uuid, 'c' || i || '@example.com',
  jsonb_build_object('display_name', 'Persona ' || i) from generate_series(1, 1000) i;`;
const semilla = (desde, hasta) => `
do $$ declare g uuid; a uuid; b uuid; e uuid; x uuid; y uuid; begin
  for i in ${desde}..${hasta} loop
    x := ('00000000-0000-0000-0ca5-' || lpad(i::text, 12, '0'))::uuid;
    y := ('00000000-0000-0000-0ca5-' || lpad((i + ${GRUPOS})::text, 12, '0'))::uuid;
    perform set_config('request.jwt.claim.sub', x::text, true);
    g := public.crear_grupo('Grupo ' || i);
    insert into public.group_members (group_id, user_id, display_name) values (g, y, 'Persona B') returning id into b;
    select id into a from public.group_members where group_id = g and user_id = x;
    for j in 1..${GASTOS} loop
      perform set_config('request.jwt.claim.sub', x::text, true);
      e := public.guardar_gasto(g, 'Gasto ' || j, 8421, jsonb_build_array(jsonb_build_object('member_id', a, 'amount_cents', 8421)),
        jsonb_build_array(jsonb_build_object('member_id', a, 'amount_cents', 4211), jsonb_build_object('member_id', b, 'amount_cents', 4210)));
      perform set_config('request.jwt.claim.sub', y::text, true);
      if j % 3 > 0 then perform public.decidir_gasto(e, true); end if;
    end loop;
  end loop; end $$;`;

const GRUPO =
  'id,name,kind,currency,auto_accept,members:group_members!group_members_group_id_fkey(id,user_id,display_name,role,left_at)';
const GASTO =
  '*,payers:expense_payers(member_id,amount_cents),shares:expense_shares(member_id,amount_cents,weight),approvals:expense_approvals(member_id,decision,reason,decided_at,by_silence),messages:expense_messages(id,member_id,kind,body,created_at)';

async function main() {
  if (!process.env.POSTGREST) throw new Error('Antes: source scripts/e2e/preparar.sh');
  console.log(`Preparando ${GRUPOS * GASTOS} gastos…`);
  execFileSync('bash', ['scripts/db.sh', 'preparar', 'carga'], {
    env: { ...process.env, DATABASE_URL: `${PG}/postgres` },
    stdio: 'inherit',
  });
  // PostgREST 12 pasa el usuario en request.jwt.claims; el de las pruebas SQL lee request.jwt.claim.sub.
  psql(
    'carga',
    '-c',
    `create or replace function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$`,
    '-c',
    `do $$ begin if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator login password 'auth' noinherit; end if; end $$`,
    '-c',
    'grant anon, authenticated, service_role to authenticator',
    '-c',
    CUENTAS,
  );
  // En cuatro tandas a la vez: cada grupo lleva su propio registro encadenado, así que no se estorban.
  const tanda = GRUPOS / 4;
  await Promise.all(
    [0, 1, 2, 3].map((k) =>
      promisify(execFile)('psql', [
        `${PG}/carga`,
        '-qAt',
        '-v',
        'ON_ERROR_STOP=1',
        '-c',
        semilla(k * tanda + 1, (k + 1) * tanda),
      ]),
    ),
  );
  psql('carga', '-c', 'analyze');
  const t0 = Date.now();
  const integridad = psql('carga', '-c', 'select private.integridad()');
  console.log(`Integridad de todos los grupos: ${Date.now() - t0} ms ${integridad}`);
  console.log(`Tamaño: ${psql('carga', '-c', "select pg_size_pretty(pg_database_size('carga'))")}`);

  const miembros = {};
  for (const fila of psql('carga', '-c', 'select group_id, user_id, id from group_members').split('\n')) {
    const [g, u, m] = fila.split('|');
    (miembros[g] ??= {})[u] = m;
  }
  const grupos = Object.entries(miembros).map(([g, m]) => {
    const [a, b] = Object.keys(m).sort();
    return { g, a: m[a], b: m[b], i: Number(a.slice(-12)) };
  });

  const rest = spawn(process.env.POSTGREST ?? 'postgrest', [], {
    env: {
      ...process.env,
      PGRST_DB_URI: 'postgres://authenticator:auth@localhost:5432/carga',
      PGRST_DB_SCHEMAS: 'public',
      PGRST_DB_ANON_ROLE: 'anon',
      PGRST_JWT_SECRET: SECRET,
      PGRST_SERVER_PORT: String(PORT),
      PGRST_DB_PRE_REQUEST: 'private.antes_de_peticion',
    },
    stdio: 'ignore',
  });
  try {
    for (let i = 0; i < 100 && !(await fetch(`${REST}/billing_config?limit=1`).catch(() => null))?.ok; i++)
      await new Promise((r) => setTimeout(r, 100));

    const pedir = async (tok, ruta, cuerpo) => {
      const r = await fetch(`${REST}/${ruta}`, {
        method: cuerpo ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
        body: cuerpo && JSON.stringify(cuerpo),
      });
      const texto = await r.text();
      if (r.status >= 300) throw new Error(`${ruta.slice(0, 40)} ${r.status} ${texto.slice(0, 160)}`);
      return JSON.parse(texto);
    };
    const abrir = async ({ g, i }) => {
      const tok = jwt(i);
      await pedir(tok, `groups?select=${GRUPO}&order=created_at.desc`);
      await pedir(tok, 'rpc/generar_recurrentes', { p_group: g });
      const [gastos] = await Promise.all([
        pedir(tok, `expenses?select=${GASTO}&group_id=eq.${g}&deleted_at=is.null&order=spent_at.desc&limit=1000`),
        pedir(tok, 'rpc/saldos_grupo', { p_group: g }),
        pedir(tok, `settlements?select=*&group_id=eq.${g}`),
      ]);
      if (gastos.length < GASTOS) throw new Error(`faltan gastos: ${gastos.length}`);
    };
    const apuntar = ({ g, a, b, i }) =>
      pedir(jwt(i), 'rpc/guardar_gasto', {
        p_group: g,
        p_description: 'Prueba de carga',
        p_amount_cents: 1001,
        p_payers: [{ member_id: a, amount_cents: 1001 }],
        p_shares: [
          { member_id: a, amount_cents: 501 },
          { member_id: b, amount_cents: 500 },
        ],
        p_client_key: crypto.randomUUID(),
      });

    let errores = 0;
    for (const [nombre, accion] of [
      ['abrir un grupo (5 peticiones)', abrir],
      ['apuntar un gasto', apuntar],
    ])
      for (const aLaVez of [1, 10, 50]) {
        const ms = [];
        const fallos = [];
        const fin = Date.now() + SEGUNDOS * 1000;
        await Promise.all(
          Array.from({ length: aLaVez }, async () => {
            while (Date.now() < fin) {
              const t = performance.now();
              try {
                await accion(grupos[Math.floor(Math.random() * grupos.length)]);
                ms.push(performance.now() - t);
              } catch (e) {
                fallos.push(e.message);
              }
            }
          }),
        );
        ms.sort((x, y) => x - y);
        const p = (q) => `${Math.round(ms[Math.floor(ms.length * q)] ?? 0)} ms`;
        console.log(
          `${nombre} · ${aLaVez} a la vez: ${(ms.length / SEGUNDOS).toFixed(0)}/s · mitad ${p(0.5)} · 95 % ${p(0.95)} · fallos ${fallos.length}${fallos[0] ? ` (${fallos[0]})` : ''}`,
        );
        errores += fallos.length;
      }
    const cuadra = psql('carga', '-c', 'select private.integridad()');
    console.log(`Integridad después de la carga: ${cuadra}`);
    if (errores || Object.values(JSON.parse(cuadra)).some((v) => v !== 0)) process.exitCode = 1;
  } finally {
    rest.kill();
    await new Promise((r) => rest.once('exit', r));
    psql('postgres', '-c', 'drop database carga');
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

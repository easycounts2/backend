/**
 * Comprueba contra un PostgREST real (el mismo motor que usa Supabase) que todas las consultas de la app
 * se entienden: cada .from('tabla').select('…') y cada .rpc('función', { … }).
 * Caza errores que las pruebas unitarias no ven, como PGRST201 (inclusión ambigua) o columnas que no existen.
 *
 * Uso: REST_URL=http://localhost:3300 JWT_SECRET=… node scripts/consultas-rest.cjs
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..', 'src');
const REST = process.env.REST_URL ?? 'http://localhost:3300';
const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('Falta JWT_SECRET');

const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) {
      if (f !== '__tests__') walk(p);
    } else if (/\.tsx?$/.test(f)) files.push(p);
  }
})(root);

const selects = [];
const rpcs = [];
for (const p of files) {
  const s = fs.readFileSync(p, 'utf8');
  const file = path.relative(root, p);
  const consts = {};
  for (const m of s.matchAll(/const ([A-Z_]+)\s*=\s*\n?\s*'([^']*)'/g)) consts[m[1]] = m[2];
  for (const m of s.matchAll(
    /\.from\(\s*'([a-z_]+)'\s*\)((?:(?!\.from\()[\s\S]){0,400}?)\.select\(\s*(?:([`'])([\s\S]*?)\3|([A-Z_]+))/g,
  )) {
    const raw = m[4] ?? consts[m[5]];
    if (raw === undefined || raw.includes('${')) continue;
    selects.push({ file, table: m[1], select: raw.replace(/\s+/g, '') });
  }
  for (const m of s.matchAll(/\.rpc\(\s*'([a-z_]+)'\s*(?:,\s*\{([^}]*)\})?/g)) {
    const keys = (m[2] ?? '')
      .split(',')
      .map((k) => k.trim().split(/[:\s]/)[0])
      .filter(Boolean);
    rpcs.push({ file, name: m[1], keys });
  }
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const head = b64({ alg: 'HS256', typ: 'JWT' });
const body = b64({ role: 'authenticated', sub: '11111111-1111-1111-1111-111111111111', exp: 4102444800 });
const jwt = `${head}.${body}.${crypto.createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url')}`;
const auth = { Authorization: `Bearer ${jwt}` };

(async () => {
  const fails = [];
  for (const q of selects) {
    const r = await fetch(`${REST}/${q.table}?select=${encodeURIComponent(q.select)}&limit=1`, { headers: auth });
    if (r.status !== 200) fails.push(`${q.file}: ${q.table} → ${r.status} ${(await r.text()).slice(0, 300)}`);
  }
  const api = await (await fetch(`${REST}/`, { headers: auth })).json();
  for (const c of rpcs) {
    const op = api.paths[`/rpc/${c.name}`]?.post;
    if (!op) {
      fails.push(`${c.file}: la función ${c.name} no existe o no se puede llamar`);
      continue;
    }
    const schema = op.parameters?.find((x) => x.in === 'body')?.schema ?? {};
    const known = Object.keys(schema.properties ?? {});
    const required = schema.required ?? [];
    const unknown = c.keys.filter((k) => !known.includes(k));
    const missing = required.filter((k) => !c.keys.includes(k));
    if (c.keys.length && (unknown.length || missing.length))
      fails.push(`${c.file}: ${c.name} desconocidos=${unknown} faltan=${missing}`);
  }
  console.log(`${selects.length} consultas y ${rpcs.length} llamadas a funciones revisadas`);
  if (fails.length) {
    console.error(fails.join('\n'));
    process.exit(1);
  }
})();

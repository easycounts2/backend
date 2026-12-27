// Supabase de juguete para pruebas e2e: auth mínima (JWT HS256) + proxy a PostgREST local.
const http = require('http'),
  crypto = require('crypto'),
  { execFileSync } = require('child_process');
const SECRET = 'una-clave-local-de-pruebas-de-32-caracteres!!',
  REST = 'http://localhost:3300',
  PORT = 9000;
const users = {}; // email -> {id,email,password,meta}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(u) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'HS256', typ: 'JWT' }),
    p = b64({
      aud: 'authenticated',
      role: u.anon ? 'authenticated' : 'authenticated',
      sub: u.id,
      email: u.email,
      is_anonymous: !!u.anon,
      iat: now,
      exp: now + 3600,
      user_metadata: u.meta,
    });
  return `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`;
}
function decode(t) {
  try {
    const [h, p, s] = t.split('.');
    if (crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url') !== s) return null;
    return JSON.parse(Buffer.from(p, 'base64url'));
  } catch {
    return null;
  }
}
const byId = (id) => Object.values(users).find((u) => u.id === id);
function userObj(u) {
  const t = new Date().toISOString();
  return {
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    email_confirmed_at: t,
    confirmed_at: t,
    created_at: t,
    updated_at: t,
    user_metadata: u.meta,
    app_metadata: { provider: u.anon ? 'anonymous' : 'email', providers: [u.anon ? 'anonymous' : 'email'] },
    identities: u.anon
      ? []
      : [{ id: u.id, user_id: u.id, provider: 'email', identity_data: { email: u.email, sub: u.id } }],
    is_anonymous: !!u.anon,
  };
}
function session(u) {
  return {
    access_token: jwt(u),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'r.' + u.id,
    user: userObj(u),
  };
}
function sql(q) {
  return execFileSync('psql', ['-h', 'localhost', '-U', 'postgres', 'rest', '-v', 'ON_ERROR_STOP=1', '-Atc', q], {
    env: { ...process.env, PGPASSWORD: 'postgres' },
  }).toString();
}
const lit = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
function createUser(email, password, meta, anon) {
  const u = { id: crypto.randomUUID(), email, password, meta: meta ?? {}, anon };
  sql(
    `insert into auth.users (id, email, raw_user_meta_data) values (${lit(u.id)}, ${lit(email)}, ${lit(JSON.stringify(u.meta))}::jsonb)`,
  );
  users[email ?? u.id] = u;
  return u;
}
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'Access-Control-Expose-Headers': '*',
};
function send(res, code, obj) {
  res.writeHead(code, { ...cors, 'Content-Type': 'application/json' });
  res.end(obj === undefined ? '' : JSON.stringify(obj));
}
const log = [];
http
  .createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', async () => {
      if (req.method === 'OPTIONS') {
        res.writeHead(200, {
          ...cors,
          'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || '*',
        });
        return res.end();
      }
      const url = new URL(req.url, 'http://x'),
        path = url.pathname;
      const tok = (req.headers.authorization || '').replace('Bearer ', ''),
        claims = decode(tok);
      const j = body && !path.startsWith('/storage/') ? JSON.parse(body) : {};
      try {
        if (path.startsWith('/rest/v1/') || path.startsWith('/storage/v1/')) {
          if (path.startsWith('/storage/')) {
            // Almacén de juguete: firma cualquier ruta y sirve un texto fijo; no guarda archivos.
            const signed = path.match(/^\/storage\/v1(\/object\/sign\/.+)$/);
            if (signed && req.method === 'POST') return send(res, 200, { signedURL: `${signed[1]}?token=prueba` });
            if (signed) {
              res.writeHead(200, { ...cors, 'Content-Type': 'text/plain' });
              return res.end('RECIBO DE PRUEBA');
            }
            // adjuntar_recibo comprueba que el archivo existe, y el almacén quita la fila al borrarlo, con los permisos
            // de quien lo pide: aquí se prueban de verdad las políticas de borrado.
            if (path.startsWith('/storage/v1/object/list/')) return send(res, 200, []);
            const upload = path.match(/^\/storage\/v1\/object\/(\w+)\/(.+)$/);
            if (upload && req.method === 'POST')
              sql(
                `insert into storage.objects (bucket_id, name, owner) values (${lit(upload[1])}, ${lit(decodeURIComponent(upload[2]))}, ${lit(claims?.sub)})`,
              );
            if (req.method === 'DELETE')
              for (const name of JSON.parse(body || '{}').prefixes ?? [])
                sql(
                  `grant delete on storage.objects to authenticated; set role authenticated; set request.jwt.claim.sub = ${lit(claims?.sub ?? '')}; delete from storage.objects where name = ${lit(name)}`,
                );
            return send(res, 200, req.method === 'DELETE' ? [] : { Key: path, Id: crypto.randomUUID() });
          }
          const headers = { ...req.headers };
          delete headers.host;
          delete headers['content-length'];
          if (!claims) delete headers.authorization;
          const r = await fetch(REST + path.slice(8) + url.search, {
            method: req.method,
            headers,
            body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
          });
          const t = await r.text();
          if (r.status >= 300)
            (log.push(`${req.method} ${path} ${r.status} ${t.slice(0, 200)}`),
              console.error('REST', req.method, path + url.search.slice(0, 120), r.status, t.slice(0, 300)));
          const h = { ...cors };
          r.headers.forEach((v, k) => {
            if (k.startsWith('access-control')) return;
            if (!['content-encoding', 'transfer-encoding', 'content-length', 'connection'].includes(k)) h[k] = v;
          });
          res.writeHead(r.status, h);
          return res.end(t);
        }
        if (path === '/auth/v1/settings')
          return send(res, 200, {
            external: { email: true, anonymous_users: true },
            disable_signup: false,
            mailer_autoconfirm: true,
          });
        if (path === '/auth/v1/signup') {
          if (!j.email) {
            const u = createUser(null, null, j.data, true);
            return send(res, 200, session(u));
          }
          if (users[j.email]) return send(res, 200, { ...userObj(users[j.email]), identities: [] });
          return send(res, 200, session(createUser(j.email, j.password, j.data ?? j.options?.data)));
        }
        if (path === '/auth/v1/token') {
          const g = url.searchParams.get('grant_type');
          if (g === 'password') {
            const u = users[j.email];
            if (!u || u.password !== j.password)
              return send(res, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
            return send(res, 200, session(u));
          }
          if (g === 'refresh_token') {
            const u = byId(String(j.refresh_token).slice(2));
            return u ? send(res, 200, session(u)) : send(res, 400, { error_code: 'refresh_token_not_found' });
          }
        }
        if (path === '/auth/v1/user') {
          const u = claims && byId(claims.sub);
          if (!u) return send(res, 401, { msg: 'no session' });
          if (req.method === 'PUT') {
            if (j.data) u.meta = { ...u.meta, ...j.data };
            // Con cuenta, el correo no cambia hasta abrir los enlaces, como en Supabase.
            if (j.email && !u.anon) return send(res, 200, { ...userObj(u), new_email: j.email });
            if (j.email) {
              delete users[u.email ?? u.id];
              u.email = j.email;
              u.anon = false;
              users[u.email] = u;
            }
            if (j.password) u.password = j.password;
          }
          return send(res, 200, userObj(u));
        }
        if (path === '/auth/v1/logout') return send(res, 204);
        if (path === '/auth/v1/__log') return send(res, 200, log);
        console.error('AUTH no soportado', req.method, path);
        return send(res, 404, { msg: 'not supported: ' + path });
      } catch (e) {
        console.error('ERR', path, e.message);
        send(res, 500, { msg: e.message });
      }
    });
  })
  .listen(PORT, () => console.log('gateway', PORT));

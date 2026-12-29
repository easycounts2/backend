// Nadie nuevo entra sin decir que tiene 18 años o más: en el registro, con una cuenta sin textos aceptados (como llega
// quien entra con Google o Apple) y por la API, saltándose la pantalla. Al borrar la cuenta queda la prueba, sin su correo.
const { execSync } = require('child_process');
const { adult, audit, BASE, chromium, person } = require('./lib.cjs');
const AUTH = 'http://localhost:9000';
const SHOTS = process.env.SHOTS;
const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};
const q = (sql) =>
  execSync('psql -h localhost -U postgres rest -At', { input: sql, env: { ...process.env, PGPASSWORD: 'postgres' } })
    .toString()
    .trim();
const button = (p, name) => p.getByRole('button', { name, exact: true }).last();
const seen = (l) =>
  l.waitFor({ timeout: 15000 }).then(
    () => true,
    () => false,
  );
async function look(p, name) {
  await p.waitForTimeout(700);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/edad-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}

(async () => {
  const b = await chromium.launch();
  const email = `edad${Date.now()}@prueba.es`;
  const missing = 'easycounts es para personas de 18 años o más. Marca la casilla para seguir.';

  console.log('\n== Registro');
  const ana = await person(b, 'edad');
  await ana.goto(BASE + '/registro');
  await ana.getByLabel('Nombre').first().fill('Ana');
  await ana
    .getByLabel(/correo/i)
    .first()
    .fill(email);
  await ana
    .getByLabel(/contraseña/i)
    .first()
    .fill('Contrasena-segura-1');
  check((await adult(ana).getAttribute('aria-checked')) === 'false', 'la casilla llega sin marcar');
  await button(ana, 'Crear cuenta').click();
  check(await seen(ana.getByText(missing)), 'sin marcarla, dice por qué no sigue');
  check(q(`select count(*) from auth.users where email = '${email}'`) === '0', 'y no crea la cuenta');
  await look(ana, 'registro-falta');
  await adult(ana).click();
  await look(ana, 'registro-marcada');
  await button(ana, 'Crear cuenta').click();
  await ana.waitForURL(/primer-grupo/, { timeout: 30000 });
  check(
    q(
      `select string_agg(kind, ',' order by kind) from consent_events c join auth.users u on u.id = c.user_id where u.email = '${email}' and granted`,
    ) === 'adult,privacy,terms',
    'queda constancia de la edad y de los textos',
  );

  console.log('\n== Cuenta sin nada aceptado, como la de Google');
  const other = `google${Date.now()}@prueba.es`;
  const session = await (
    await fetch(`${AUTH}/auth/v1/signup`, {
      method: 'POST',
      body: JSON.stringify({ email: other, password: 'Contrasena-segura-1', data: { full_name: 'Bruno' } }),
    })
  ).json();
  const api = (path, body) =>
    fetch(`${AUTH}/rest/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  const refused = await api('rpc/crear_grupo', { p_name: 'Saltado' });
  check(
    refused.status === 403 && (await refused.json()).code === 'edad_sin_confirmar',
    `por la API no puede crear un grupo (${refused.status})`,
  );
  check((await api('groups?select=id')).status === 403, 'ni leer grupos');
  check((await api('profiles?select=id')).status === 200, 'pero sí ver su propio perfil');
  const bruno = await person(b, 'google');
  await bruno.goto(BASE + '/acceso');
  await bruno
    .getByLabel(/correo/i)
    .first()
    .fill(other);
  await bruno
    .getByLabel(/contraseña/i)
    .first()
    .fill('Contrasena-segura-1');
  await button(bruno, 'Iniciar sesión').click();
  check(await seen(bruno.getByText('Antes de empezar')), 'al entrar, se le pregunta antes que nada');
  await look(bruno, 'consentimientos');
  await bruno.goto(BASE + '/grupos/nuevo');
  check(await seen(bruno.getByText('Antes de empezar')), 'ir a otra dirección no se lo salta');
  await button(bruno, 'Aceptar y continuar').click();
  check(await seen(bruno.getByText(missing)), 'sin la casilla, no sigue');
  await look(bruno, 'consentimientos-falta');
  await adult(bruno).click();
  await button(bruno, 'Aceptar y continuar').click();
  check(
    await bruno
      .getByText('Antes de empezar')
      .waitFor({ state: 'hidden', timeout: 15000 })
      .then(
        () => true,
        () => false,
      ),
    'con ella, entra',
  );
  check((await api('rpc/crear_grupo', { p_name: 'Ahora sí' })).status === 200, 'y ya puede crear un grupo');

  console.log('\n== Borrar la cuenta');
  await ana.goto(BASE + '/perfil/borrar-cuenta');
  await seen(button(ana, 'Borrar mi cuenta para siempre'));
  await look(ana, 'borrar');
  await button(ana, 'Borrar mi cuenta para siempre').click();
  await ana.waitForURL(/bienvenida/, { timeout: 15000 }).catch(() => null);
  check(q(`select count(*) from auth.users where email = '${email}'`) === '0', 'la cuenta se borra');
  check(
    q(`select string_agg(kind, ',' order by kind) from private.buscar_prueba('${email}')`) === 'adult,privacy,terms',
    'queda la prueba, y se encuentra con el correo',
  );
  check(
    q(`select count(*) from private.consent_proofs p where to_jsonb(p)::text like '%prueba.es%'`) === '0',
    'sin el correo escrito',
  );
  const errors = [...ana.errors, ...bruno.errors];
  check(!errors.length, `sin errores en consola ${errors.join(' / ')}`);
  await b.close();
  if (fails.length) {
    console.log('\nFALLAN ' + fails.length);
    process.exit(1);
  }
  console.log('\nEdad y prueba: todo bien');
})();

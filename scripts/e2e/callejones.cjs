// Salidas y avisos: enlace caducado, ayuda sin cuenta, formulario a medias y ceder la propiedad.
// Se lanza después de dinero.cjs (ver run.sh); usa las cuentas de Ana y Bruno que deja flow.cjs.
const { chromium, devices, BASE, audit } = require('./lib.cjs');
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
const text = (p, t) => p.getByText(t).filter({ visible: true }).first();
const sees = (p, t, timeout = 15000) =>
  text(p, t)
    .waitFor({ timeout })
    .then(
      () => true,
      () => false,
    );
async function open(b) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await ctx.route('https://www.google.com/**', (r) => r.fulfill({ body: 'fuera' }));
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  return p;
}
async function look(p, name) {
  await p.waitForTimeout(900);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/callejones-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}

(async () => {
  const b = await chromium.launch();

  console.log('\n== Sin cuenta');
  const anon = await open(b);
  await anon.goto(`${BASE}/unirse/${'x'.repeat(43)}`);
  check(await sees(anon, /puede crear otro en su grupo/), 'enlace que no vale: dice cómo conseguir otro');
  await look(anon, 'enlace-malo');
  await button(anon, 'Ir al inicio').click();
  await anon.waitForURL(/bienvenida/);
  check(true, 'y se puede salir de ahí');
  await anon.goto(`${BASE}/ayuda`);
  await button(anon, '¿easycounts mueve dinero?').click();
  check(await sees(anon, /No nos conectamos a tu banco/), 'la ayuda se abre sin cuenta');
  await look(anon, 'ayuda');
  await button(anon, 'Borrar mi cuenta').click();
  await anon.waitForURL(/borrar-cuenta/);
  await look(anon, 'borrar-cuenta');
  await button(anon, 'Entrar para borrarla').click();
  await anon.waitForURL(/acceso/);
  check(true, 'cómo borrar la cuenta, y de ahí a entrar');
  // Un almacén que no deja leer la sesión no puede dejar el símbolo girando.
  const locked = await open(b);
  await locked.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denegado', 'SecurityError');
      },
    });
  });
  await locked.goto(BASE);
  check(
    await sees(locked, /Siguiente|Empezar|Continuar/, 20000),
    'con el almacén del navegador bloqueado, la app abre',
  );
  // La letra no llega: se abre con la del sistema.
  const plain = await open(b);
  await plain.context().route('**/*.ttf*', (r) => r.abort());
  await plain.goto(BASE);
  check(await sees(plain, /Siguiente|Empezar|Continuar/, 25000), 'sin la letra, la app abre');
  await look(plain, 'sin-letra');

  console.log('\n== Formulario a medias');
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [anaId, brunoId] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const g = q(`set request.jwt.claim.sub = '${anaId}'; select public.crear_grupo('Salidas', 'pareja', 'EUR', false)`)
    .match(/[0-9a-f-]{36}/g)
    .at(-1);
  q(
    `insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${brunoId}', 'Bruno', 'member')`,
  );
  const ana = await open(b);
  const dialogs = [];
  ana.on('dialog', (d) => {
    dialogs.push(d.type());
    void d.accept();
  });
  await ana.goto(BASE + '/acceso');
  await ana.getByLabel('Correo').first().fill('ana@prueba.es');
  await ana.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await ana.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await ana.waitForURL((u) => !u.pathname.includes('acceso'));

  const form = async () => {
    await ana.goto(`${BASE}/grupos/${g}`);
    await button(ana, 'Añadir gasto').click();
    await ana.waitForURL(/gasto\/nuevo/);
    await ana.waitForTimeout(700);
  };
  await form();
  await button(ana, 'Atrás').click();
  await ana.waitForURL((u) => u.pathname.endsWith(g));
  check(true, 'con el formulario vacío se sale sin preguntas');

  await form();
  await ana.getByLabel('Importe').filter({ visible: true }).first().fill('12,50');
  await button(ana, 'Atrás').click();
  check(await sees(ana, 'Hay cambios sin guardar. Si sales, se pierden.'), 'con datos, pregunta antes de salir');
  await look(ana, 'pregunta-al-salir');
  await button(ana, 'Seguir aquí').click();
  check(
    (await ana.getByLabel('Importe').filter({ visible: true }).first().inputValue()) === '12,50',
    'quedarse conserva lo escrito',
  );
  await ana.goBack().catch(() => undefined);
  check(
    await sees(ana, 'Hay cambios sin guardar. Si sales, se pierden.', 5000),
    'también con el botón atrás del navegador',
  );
  await button(ana, 'Salir sin guardar').click();
  await ana.waitForURL((u) => u.pathname.endsWith(g));
  check(true, 'salir sin guardar sale');

  await form();
  await ana.getByLabel('Importe').filter({ visible: true }).first().fill('12,50');
  await ana.getByLabel('Concepto').filter({ visible: true }).first().fill('Pan');
  await button(ana, 'Guardar gasto').click();
  await ana.waitForURL((u) => u.pathname.endsWith(g));
  check(
    q(`select count(*) from expenses where group_id = '${g}' and description = 'Pan'`) === '1',
    'guardar sale sin preguntar y guarda una vez',
  );

  // La salida rápida no puede quedarse en un «¿Salir de la página?».
  await ana.goto(`${BASE}/seguridad`);
  await ana.getByRole('switch', { name: /salida rápida/i }).click();
  await form();
  await ana.getByLabel('Importe').filter({ visible: true }).first().fill('9');
  dialogs.length = 0;
  await button(ana, 'Salida rápida').click();
  await ana.waitForURL(/google/);
  check(!dialogs.length, 'la salida rápida sale con un formulario a medias, sin preguntas');

  console.log('\n== Ceder la propiedad');
  const bruno = q(`select id from group_members where group_id = '${g}' and user_id = '${brunoId}'`);
  await ana.goto(`${BASE}/grupos/${g}/miembro/${bruno}`);
  await button(ana, 'Hacer propietario').click();
  await ana.waitForTimeout(600);
  const role = () => q(`select role from group_members where id = '${bruno}'`);
  check(role() === 'member', 'el primer toque solo avisa');
  await look(ana, 'ceder');
  await button(ana, 'Hacer propietario').click();
  await ana.waitForTimeout(1200);
  check(role() === 'owner', 'el segundo cede la propiedad');

  for (const [n, p] of Object.entries({ anon, plain, ana }))
    check(!p.errors.length, `sin errores (${n}) ${p.errors[0] ?? ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((err) => {
  console.log('FALLA paso interrumpido: ' + err.message);
  process.exit(1);
});

// Registro comprobable, seguridad y uso a solas: Ana lleva las cuentas sin invitar a nadie, corrige un
// gasto, saca el informe (PDF, CSV y archivo de datos) y alguien SIN cuenta lo comprueba. Luego se
// cambia un dato por detrás y tiene que notarse. Al final, un grupo «sin mensajes» entre dos personas.
// Se lanza después de flow.cjs (ver run.sh).
const { adult, chromium, devices, BASE, audit } = require('./lib.cjs');
const { execSync } = require('child_process');
const { createHash } = require('crypto');
const fs = require('fs');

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
const desktop = { viewport: { width: 1280, height: 820 } };

async function open(b, device = devices['iPhone 13']) {
  const ctx = await b.newContext({ ...device, locale: 'es-ES', timezoneId: 'Europe/Madrid', acceptDownloads: true });
  await ctx.route('https://www.google.com/**', (r) => r.fulfill({ body: 'fuera' }));
  await ctx.addInitScript(() => {
    window.print = () => (window.printed = (window.printed || 0) + 1);
  });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text().slice(0, 200)));
  return p;
}
// Captura y, de paso, accesibilidad AA y reflujo de cada pantalla nueva.
async function look(p, name) {
  await p.waitForTimeout(900);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/registro-${name}.png`, fullPage: false });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}
async function register(p, name, email) {
  await p.goto(BASE + '/registro');
  await p.getByLabel('Nombre').first().fill(name);
  await p
    .getByLabel(/correo/i)
    .first()
    .fill(email);
  await p
    .getByLabel(/contraseña/i)
    .first()
    .fill('Contrasena-segura-1');
  await adult(p).click();
  await button(p, 'Crear cuenta').click();
  await p.waitForURL(/primer-grupo/, { timeout: 30000 });
}
async function download(p, name) {
  const [d] = await Promise.all([p.waitForEvent('download'), button(p, name).click()]);
  return fs.readFileSync(await d.path());
}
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

(async () => {
  const b = await chromium.launch();
  const ana = await open(b);
  const stamp = Date.now();

  console.log('\n== A solas');
  await register(ana, 'Ana', `sola${stamp}@prueba.es`);
  await ana.getByText('Coparentalidad', { exact: true }).last().click();
  await button(ana, 'Continuar').click();
  await field(ana, 'Nombre del grupo').fill('Los peques');
  await button(ana, 'Crear grupo').click();
  check(await sees(ana, '¿Es seguro invitar a la otra persona?'), 'antes de invitar pregunta si es seguro');
  await look(ana, 'primer-grupo');
  await button(ana, 'No, o no lo sé').click();
  await ana.waitForURL(/seguridad/);
  await look(ana, 'seguridad');
  await ana.getByRole('switch', { name: /salida rápida/i }).click();
  await button(ana, 'Salida rápida').waitFor();
  await look(ana, 'seguridad-con-salida');
  await button(ana, 'Atrás').click();
  await button(ana, 'Llevarlo sin invitar a nadie').click();
  await ana.waitForURL(/gasto\/nuevo/);
  const id = ana.url().match(/grupos\/([\w-]+)/)[1];
  check(
    q(`select count(*), count(user_id) from group_members where group_id = '${id}'`) === '2|1',
    'la otra persona entra sin cuenta: nadie recibe nada',
  );
  await ana.waitForTimeout(1500); // nadie teclea un gasto en menos: por debajo, la recarga se funde con la anterior
  await field(ana, 'Importe').fill('90');
  await field(ana, 'Concepto').fill('Libros de texto');
  await button(ana, 'Guardar gasto').click();
  await ana.waitForURL(new RegExp(`/grupos/${id}/?$`), { timeout: 15000 });
  check(await sees(ana, /no tiene cuenta y no ha confirmado nada/), 'el grupo avisa de que solo lo apunta una parte');
  check(await sees(ana, 'Libros de texto'), 'el gasto recién apuntado ya se ve en el grupo');
  await look(ana, 'grupo-a-solas');
  const e = q(`select id from expenses where group_id = '${id}'`);
  await ana.goto(`${BASE}/grupos/${id}/gasto/nuevo?expenseId=${e}`);
  await ana.waitForFunction(() => document.querySelector('input[aria-label="Concepto"]')?.value === 'Libros de texto');
  await field(ana, 'Importe').fill('84,20');
  await ana
    .getByRole('button', { name: /^Guardar/ })
    .last()
    .click();
  await ana.waitForTimeout(2500);
  check(
    q(`select amount_cents from expenses where id = '${e}'`) === '8420' &&
      q(`select sum(amount_cents) from expense_shares where expense_id = '${e}'`) === '8420',
    'corregido a 84,20 € y el reparto suma lo mismo',
  );

  console.log('\n== Informe');
  await ana.goto(`${BASE}/grupos/${id}/informe`);
  await ana.getByText('Todo el historial', { exact: true }).last().click();
  await button(ana, 'Generar informe').click();
  check(await sees(ana, 'Informe generado y guardado.'), 'el informe de «Todo el historial» se genera');
  await button(ana, 'Comprobar el registro').click();
  check(await sees(ana, /^Cuadra: \d+ cambios? anotados?\.$/), 'el registro del grupo cuadra');
  await look(ana, 'informe');
  const [hash, serial] = q(`select hash, content->>'serial' from legal_reports where group_id = '${id}'`).split('|');

  const json = await download(ana, 'Archivo de datos');
  check(createHash('sha256').update(json).digest('hex') === hash, 'la huella del archivo descargado es la del informe');
  const csv = (await download(ana, 'Compartir CSV')).toString();
  check(csv.includes(serial) && csv.includes(hash), 'el CSV lleva el número de registro y la huella');
  check(/importe: 90,00\s€ → 84,20\s€/.test(csv), 'el CSV enseña el importe anterior');
  check(csv.includes('Informe de una sola parte'), 'el CSV dice que es de una sola parte');

  await button(ana, 'Compartir PDF').click();
  await ana.waitForFunction(() => window.printed === 1);
  await ana.emulateMedia({ media: 'print' });
  const paper = await ana.evaluate(() => ({
    text: document.querySelector('#print-sheet')?.shadowRoot.textContent ?? '',
    rest: [...document.body.children].filter((x) => x.id !== 'print-sheet' && getComputedStyle(x).display !== 'none')
      .length,
  }));
  check(paper.rest === 0, 'al imprimir sale el informe y no la pantalla de la app');
  check(
    paper.text.includes(serial) && paper.text.includes(hash) && /90,00\s€ → 84,20\s€/.test(paper.text),
    'el PDF lleva el mismo número, la misma huella y el importe anterior',
  );
  if (process.env.SHOTS) await ana.pdf({ path: `${process.env.SHOTS}/informe.pdf`, format: 'A4' });
  await ana.emulateMedia({ media: null });

  console.log('\n== Verificador, sin cuenta');
  const lawyer = await open(b, desktop);
  await lawyer.goto(BASE + '/verificar');
  await lawyer.getByText('Comprobar un informe').filter({ visible: true }).first().waitFor();
  await look(lawyer, 'verificar');
  const pick = async (name, body) => {
    const [c] = await Promise.all([lawyer.waitForEvent('filechooser'), button(lawyer, 'Elegir archivo').click()]);
    await c.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) });
  };
  const title = (t) => sees(lawyer, new RegExp(`^${t}$`));
  await pick('informe.json', json);
  check(await title('Coincide'), 'el archivo auténtico coincide');
  check(
    (await sees(lawyer, /84,20/)) && (await sees(lawyer, /una sola parte/)),
    'enseña el total y que es de una parte',
  );
  await look(lawyer, 'verificar-coincide');
  await pick('retocado.json', json.toString().replace('8420', '9420'));
  check(await title('No consta'), 'un archivo retocado no consta');
  await lawyer.waitForTimeout(500);
  check(
    await lawyer.evaluate(() =>
      [...document.querySelectorAll('h1,[role=heading]')].some((h) => {
        const r = h.getBoundingClientRect();
        return h.textContent === 'No consta' && r.top >= 0 && r.bottom <= innerHeight;
      }),
    ),
    'el resultado queda a la vista aunque el botón estuviera más abajo',
  );
  await look(lawyer, 'verificar-no-consta');
  const phone = await open(b);
  await phone.goto(`${BASE}/verificar#${hash}`);
  check(await sees(phone, /^Coincide$/), 'el enlace del PDF lo comprueba al abrirse, en el móvil');
  await look(phone, 'verificar-movil');

  console.log('\n== Alguien cambia un dato por detrás');
  q(
    `alter table expenses disable trigger user; update expenses set description = 'Otra cosa' where id = '${e}'; alter table expenses enable trigger user;`,
  );
  await button(ana, 'Comprobar el registro').click();
  check(await sees(ana, /^NO cuadra/), 'la app avisa de que el registro no cuadra');
  q(
    `alter table expenses disable trigger user; update expenses set description = 'Libros de texto' where id = '${e}'; alter table expenses enable trigger user;`,
  );

  console.log('\n== Grupo sin mensajes');
  const g = q("select id from groups where name = 'Piso Lavapiés'");
  const bruno = await open(b);
  const login = async (p, email) => {
    await p.goto(BASE + '/acceso');
    await p.getByLabel('Correo').first().fill(email);
    await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
    await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
    await p.waitForURL((u) => !u.pathname.includes('acceso'));
  };
  const ana2 = await open(b);
  await login(ana2, 'ana@prueba.es');
  await login(bruno, 'bruno@prueba.es');
  await ana2.goto(`${BASE}/grupos/${g}/ajustes`);
  await ana2.getByRole('switch', { name: /Grupo sin mensajes/ }).click();
  await ana2.waitForTimeout(1500);
  check(q(`select no_messages from group_safety where group_id = '${g}'`) === 't', 'Ana activa «sin mensajes»');
  await ana2.goto(`${BASE}/grupos/${g}/gasto/nuevo`);
  await field(ana2, 'Importe').fill('12');
  await field(ana2, 'Concepto').fill('Bombillas');
  await button(ana2, 'Guardar gasto').click();
  await ana2.waitForURL(new RegExp(`/grupos/${g}/?$`));
  const x = q("select id from expenses where description = 'Bombillas'");
  await bruno.goto(`${BASE}/grupos/${g}/gasto/${x}`);
  await button(bruno, 'Rechazar').click();
  await bruno.getByText('No estaba acordado', { exact: true }).last().click();
  check(
    (await bruno.locator('textarea').filter({ visible: true }).count()) === 0,
    'al rechazar no hay dónde escribir: se elige una frase',
  );
  await look(bruno, 'rechazar-sin-mensajes');
  await button(bruno, 'Rechazar gasto').click();
  await bruno.waitForTimeout(2000);
  check(
    q(`select reason from expense_approvals where expense_id = '${x}' and decision = 'rejected'`) ===
      'No estaba acordado',
    'el rechazo queda guardado con la frase neutra',
  );
  q(`delete from group_safety where group_id = '${g}'`);

  console.log('\n== Salida rápida');
  await ana.goto(`${BASE}/grupos/${id}`);
  await button(ana, 'Salida rápida').click();
  await ana.waitForURL(/google/);
  check(true, 'sale a Google desde cualquier pantalla');

  for (const [n, p] of Object.entries({ ana, ana2, bruno, lawyer, phone }))
    check(!p.errors.length, `sin errores en la consola (${n}) ${p.errors[0] ?? ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((err) => {
  console.log('FALLA paso interrumpido: ' + err.message);
  process.exit(1);
});

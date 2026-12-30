// Cifras completas: 640 gastos en el CSV y el PDF, importar sin inventar nada y quitar a alguien que debe dinero.
// Se lanza después de registro.cjs (ver run.sh); usa las cuentas de Ana y Bruno que deja flow.cjs.
const { chromium, devices, BASE, audit } = require('./lib.cjs');
const { execSync } = require('child_process');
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
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/dinero-${name}.png`, fullPage: false });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}
async function download(p, name) {
  const [d] = await Promise.all([p.waitForEvent('download'), button(p, name).click()]);
  return fs.readFileSync(await d.path());
}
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
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const anaId = uid('ana@prueba.es');
  const brunoId = uid('bruno@prueba.es');
  const as = (id, sql) => q(`set request.jwt.claim.sub = '${id}'; ${sql}`).split('\n').pop();

  // Un grupo con 640 gastos ya aceptados: más de las 200 filas que se leían antes y más de una página de ahora.
  const g = as(anaId, "select public.crear_grupo('Historial largo', 'amigos', 'EUR', false)").replace(
    /^.*?([0-9a-f-]{36}).*$/s,
    '$1',
  );
  q(
    `insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${brunoId}', 'Bruno', 'member')`,
  );
  const m = (name) => q(`select id from group_members where group_id = '${g}' and display_name = '${name}'`);
  const [a, br] = [q(`select id from group_members where group_id = '${g}' and user_id = '${anaId}'`), m('Bruno')];
  // Contar sin preguntar pide el sí de las dos personas.
  q(`update groups set auto_accept = true where id = '${g}';
     insert into group_agreements (group_id, member_id, kind, terms)
     select group_id, id, 'rules', private.group_terms(group_id) from group_members where group_id = '${g}'`);
  as(
    anaId,
    `select count(public.guardar_gasto(p_group => '${g}', p_description => 'Gasto ' || i, p_amount_cents => 1001,
       p_payers => jsonb_build_array(jsonb_build_object('member_id', '${a}', 'amount_cents', 1001)),
       p_shares => jsonb_build_array(jsonb_build_object('member_id', '${a}', 'amount_cents', 501), jsonb_build_object('member_id', '${br}', 'amount_cents', 500)),
       p_split => 'equal', p_spent_at => (current_date - (i % 25))::date)) from generate_series(1, 640) i`,
  );
  q(`update groups set auto_accept = false where id = '${g}'`);
  check(
    q(`select count(*) from expenses where group_id = '${g}' and status = 'accepted'`) === '640',
    '640 gastos preparados',
  );

  const login = async (p, email) => {
    await p.goto(BASE + '/acceso');
    await p.getByLabel('Correo').first().fill(email);
    await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
    await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
    await p.waitForURL((u) => !u.pathname.includes('acceso'));
  };
  const ana = await open(b);
  await login(ana, 'ana@prueba.es');

  console.log('\n== CSV, PDF y pantallas con más de 200 gastos');
  await ana.goto(`${BASE}/grupos/${g}/gastos`);
  check(await sees(ana, /· 640$/), 'la lista del grupo cuenta los 640');
  await button(ana, 'Ver más').click();
  await ana.waitForTimeout(500);
  check((await ana.getByText(/^Gasto \d+$/).count()) === 120, '«Ver más» añade 60, no los 640 de golpe');
  await ana.goto(`${BASE}/grupos/${g}/exportar`);
  const rows = (await download(ana, 'Exportar CSV (Excel)'))
    .toString()
    .split('\r\n')
    .map((r) => r.split(';'));
  const spent = rows.filter((r) => r[1] === 'Gasto');
  const cents = (v) => Number(v.replace(',', ''));
  const paid = rows.find((r) => r[0] !== '' && r.length === 5 && cents(r[1]) > 0);
  check(new Set(spent.map((r) => r[2])).size === 640, `el CSV lleva los 640 gastos, sin repetir (${spent.length})`);
  check(
    spent.reduce((s, r) => s + cents(r[4]), 0) === cents(paid[1]) && cents(paid[1]) === 640640,
    'y suman lo mismo que el saldo: 6.406,40 €',
  );
  await button(ana, 'Exportar PDF').click();
  await ana.waitForFunction(() => window.printed > 0);
  await ana.emulateMedia({ media: 'print' });
  const paper = await ana.evaluate(() => document.querySelector('#print-sheet')?.shadowRoot.textContent ?? '');
  check(new Set(paper.match(/Gasto \d+/g)).size === 640, 'el PDF también');
  await ana.emulateMedia({ media: null });

  console.log('\n== Importar');
  const csv = [
    'Fecha;Tipo;Concepto;Importe;Moneda;Pagó;Reparto',
    '01/12/2026;Gasto;Colegio e2e;100,00;EUR;Ana: 60,00 | Bruno: 40,00;Ana: 70,00 | Bruno: 30,00',
    '02/12/2026;Gasto;Pan e2e;2,01;EUR;Bruno;',
    '03/12/2026;Gasto;Devolución e2e;-50,00;EUR;Ana;',
    '04/12/2026;Gasto;Hotel e2e;100,00;USD;Ana;',
  ].join('\n');
  await ana.goto(`${BASE}/grupos/${g}/importar`);
  const [c] = await Promise.all([ana.waitForEvent('filechooser'), button(ana, 'Elegir archivo CSV').click()]);
  await c.setFiles({ name: 'g.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  check(await sees(ana, '2 gastos listos · 2 con errores (no se importarán)'), 'avisa de las dos filas que no entran');
  check(await sees(ana, /Es una devolución/), 'explica la devolución');
  check(await sees(ana, /Está en USD y el grupo va en EUR/), 'explica la otra moneda');
  await look(ana, 'importar');
  await button(ana, 'Importar 2 gastos').click();
  check(await sees(ana, /^2 gastos importados/), 'importa los dos buenos');
  const saved = (d, table) =>
    q(
      `select string_agg(m.display_name || ' ' || x.amount_cents, ', ' order by m.display_name) from ${table} x join expenses e on e.id = x.expense_id join group_members m on m.id = x.member_id where e.group_id = '${g}' and e.description = '${d}'`,
    );
  const who = q(`select display_name from group_members where id = '${a}'`);
  check(saved('Colegio e2e', 'expense_payers') === `${who} 6000, Bruno 4000`, 'cada uno pagó lo que dice el archivo');
  check(saved('Colegio e2e', 'expense_shares') === `${who} 7000, Bruno 3000`, 'el 70/30 se guarda 70/30');
  check(
    q(`select count(*) from expenses where group_id = '${g}' and description ~ 'e2e'`) === '2',
    'nada más se ha guardado',
  );

  console.log('\n== Importar de Splitwise y de Tricount (archivos sintéticos)');
  const upload = async (name, lines) => {
    await ana.goto(`${BASE}/grupos/${g}/importar`);
    const [ch] = await Promise.all([ana.waitForEvent('filechooser'), button(ana, 'Elegir archivo CSV').click()]);
    await ch.setFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(lines.join('\r\n')) });
  };
  const pick = (name, member) =>
    ana.getByRole('radiogroup', { name, exact: true }).getByRole('radio', { name: member, exact: true }).click();
  await upload('splitwise.csv', [
    'Fecha,Descripción,Categoría,Coste,Moneda,Ana García,Bruno López',
    '',
    '2026-12-01,Dentista sw,General,90.01,EUR,30.01,-30.01',
    '2026-12-02,Agua sw,General,10.00,EUR,-7.50,7.50',
    '2026-12-03,Bruno L. pagó a Ana G.,Pago,26.75,EUR,-26.75,26.75',
    '2026-12-22,Saldo total, , ,EUR,-4.24,4.24',
  ]);
  check(await sees(ana, '¿Quién es quién?'), 'los nombres con apellido se preguntan');
  check(await sees(ana, '0 gastos listos · 2 con errores (no se importarán)'), 'y hasta entonces no se importa nada');
  await look(ana, 'quien-es-quien');
  await pick('Ana García', who);
  await pick('Bruno López', 'Bruno');
  check(
    await sees(ana, '2 gastos listos para importar'),
    'con las personas elegidas entran los dos, sin el pago ni el total',
  );
  await look(ana, 'quien-es-quien-2');
  await button(ana, 'Importar 2 gastos').click();
  check(await sees(ana, /^2 gastos importados/), 'Splitwise importado');
  check(saved('Dentista sw', 'expense_payers') === `${who} 9001`, 'pagó Ana 90,01 €');
  check(saved('Dentista sw', 'expense_shares') === `${who} 6000, Bruno 3001`, 'reparto 60,00 / 30,01 al céntimo');
  check(saved('Agua sw', 'expense_shares') === `${who} 750, Bruno 250`, 'reparto 7,50 / 2,50 con otro pagador');
  await upload('tricount.csv', [
    'Title;Amount;Currency;Exchange rate;Amount in default currency;Date & time;Paid by;Type;Paid for Ana García;Paid for Bruno López',
    'Super tc;-62,40;EUR;1;-62,40;02/12/2026 18:32;Ana García;Normal;40,00;22,40',
    'Hotel tc;-100,00;USD;0,9;-90,00;03/12/2026 10:00;Bruno López;Normal;75,00;25,00',
    'Bruno reembolsa;-26,75;EUR;1;-26,75;05/12/2026 20:00;Bruno López;Money transfer;26,75;0,00',
  ]);
  await pick('Ana García', who);
  await pick('Bruno López', 'Bruno');
  await button(ana, 'Importar 2 gastos').click();
  check(await sees(ana, /^2 gastos importados/), 'Tricount importado');
  check(saved('Super tc', 'expense_shares') === `${who} 4000, Bruno 2240`, 'Tricount: reparto 40,00 / 22,40');
  check(
    saved('Hotel tc', 'expense_shares') === `${who} 6750, Bruno 2250`,
    'Tricount: 100 USD entran como 90,00 €, 75/25',
  );

  console.log('\n== Quitar a quien debe, y saldarlo después');
  await ana.goto(`${BASE}/grupos/${g}/miembro/${br}`);
  await button(ana, 'Quitar del grupo').click();
  check(await sees(ana, /^Todavía le toca poner 3\.200,00\s€/), 'el primer toque dice cuánto debe');
  check(q(`select left_at is null from group_members where id = '${br}'`) === 't', 'y no quita a nadie');
  await look(ana, 'quitar');
  await button(ana, 'Quitar del grupo').click();
  await ana.waitForTimeout(2000);
  check(q(`select left_at is null from group_members where id = '${br}'`) === 'f', 'el segundo toque sí');
  await ana.goto(`${BASE}/grupos/${g}/liquidar`);
  check(await sees(ana, /Bruno/), 'al liquidar sale su nombre');
  check(!(await ana.locator('body').innerText()).includes('?'), 'y ningún «?»');
  await look(ana, 'liquidar');

  check(!ana.errors.length, `sin errores en la consola ${ana.errors[0] ?? ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((err) => {
  console.log('FALLA paso interrumpido: ' + err.message);
  process.exit(1);
});

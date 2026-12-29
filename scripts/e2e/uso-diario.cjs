// El día a día: buscar, aceptar varios, recurrente 70/30, regla parada, recibo en PDF, idioma y correo.
// Se lanza después de callejones.cjs (ver run.sh); usa las cuentas de Ana y Bruno que deja flow.cjs.
const { chromium, devices, BASE, audit } = require('./lib.cjs');
const { execSync } = require('child_process');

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
const as = (uid, sql) => q(`set request.jwt.claim.sub = '${uid}'; ${sql}`);
const last = (out) => out.match(/[0-9a-f-]{36}/g).at(-1);
const visible = (l) => l.filter({ visible: true });
const button = (p, name) => visible(p.getByRole('button', { name, exact: true })).last();
const field = (p, name) => visible(p.getByLabel(name, { exact: true })).last();
const sees = (p, t, timeout = 15000) =>
  visible(p.getByText(t))
    .first()
    .waitFor({ timeout })
    .then(
      () => true,
      () => false,
    );
async function open(b, email) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  ctx.setDefaultTimeout(12000);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(BASE + '/acceso');
  await p.getByLabel('Correo').first().fill(email);
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.waitForURL((u) => !u.pathname.includes('acceso'));
  return p;
}
async function look(p, name) {
  await p.waitForTimeout(900);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/uso-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}

(async () => {
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [anaId, brunoId] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const g = last(as(anaId, `select public.crear_grupo('Casa', 'pareja', 'EUR', false)`));
  q(
    `insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${brunoId}', 'Bruno', 'member')`,
  );
  const member = (u) => q(`select id from group_members where group_id = '${g}' and user_id = '${u}'`);
  const [ana, bruno] = [member(anaId), member(brunoId)];
  const add = (what, cents, category, day) =>
    last(
      as(
        anaId,
        `select public.guardar_gasto(p_group => '${g}', p_description => '${what}', p_amount_cents => ${cents},
          p_payers => '[{"member_id":"${ana}","amount_cents":${cents}}]',
          p_shares => '[{"member_id":"${ana}","amount_cents":${cents - Math.floor(cents / 2)}},{"member_id":"${bruno}","amount_cents":${Math.floor(cents / 2)}}]',
          p_split => 'equal', p_category => '${category}', p_spent_at => '${day}', p_note => null,
          p_client_key => gen_random_uuid())`,
      ),
    );
  const day = (n) => q(`select (current_date - ${n})::text`);
  add('Café', 240, 'restaurantes', day(2));
  const compra = add('Compra', 2490, 'supermercado', day(3));
  add('Luz', 6001, 'casa', day(40));
  // Solo de Ana: no piden decisión a nadie. El buscador aparece cuando la lista ya no cabe.
  for (let n = 1; n <= 4; n++)
    as(
      anaId,
      `select public.guardar_gasto(p_group => '${g}', p_description => 'Cosa ${n}', p_amount_cents => 100,
        p_payers => '[{"member_id":"${ana}","amount_cents":100}]',
        p_shares => '[{"member_id":"${ana}","amount_cents":100}]', p_client_key => gen_random_uuid())`,
    );

  const b = await chromium.launch();
  const p = await open(b, 'bruno@prueba.es');

  console.log('\n== Buscar');
  await p.goto(`${BASE}/grupos/${g}`);
  await visible(p.getByText('Ver todos')).last().click();
  await p.waitForURL(/\/gastos/);
  await visible(p.getByText('Buscar gastos')).last().click();
  await p.waitForURL(/buscar/);
  const found = async () => {
    await p.waitForTimeout(500);
    const all = await visible(p.getByText(/^(Café|Compra|Luz|Cosa \d)$/)).allInnerTexts();
    return [...new Set(all)].sort().join();
  };
  check(await sees(p, /^7 gastos · 91,31/), 'sin filtros: todos y su total');
  await field(p, 'Concepto, nota o importe').fill('cafe');
  check((await found()) === 'Café', '«cafe» sin tilde encuentra «Café»');
  await field(p, 'Concepto, nota o importe').fill('24,90');
  check((await found()) === 'Compra', '«24,90» encuentra el gasto de ese importe');
  await button(p, 'Quitar todo').click();
  await button(p, 'Filtros').click();
  await look(p, 'buscar');
  await visible(p.getByRole('radio', { name: 'Casa y suministros' }))
    .last()
    .click();
  check((await found()) === 'Luz', 'filtrar por categoría');
  await p.reload();
  check(await sees(p, /^7 gastos/), 'recargar la dirección de buscar funciona');

  console.log('\n== Actividad');
  await p.goto(`${BASE}/actividad`);
  check(await sees(p, /^Te toca decidir \d+ cosas$/), 'Actividad dice cuántas cosas te tocan');
  check(
    (await visible(p.getByText('Café', { exact: true })).count()) === 1,
    'y lo que ya está arriba no se repite abajo',
  );

  console.log('\n== Aceptar varios');
  await p.goto(`${BASE}/grupos/${g}/gastos`);
  await visible(p.getByText('Elegir cuáles (3)')).last().click();
  await p.waitForURL(/revisar/);
  check(await sees(p, 'Te toca revisar 3 gastos'), 'dice cuántos quedan');
  const boxes = () => visible(p.getByRole('checkbox'));
  check((await boxes().count()) === 4 && !(await p.getByRole('checkbox', { checked: true }).count()), 'nada marcado');
  // Ana cambia la compra mientras Bruno la mira: aceptarla sería aceptar algo que no ha visto.
  q(`update expenses set version = version + 1 where id = '${compra}'`);
  await visible(p.getByRole('checkbox', { name: 'Marcar todos' })).click();
  check(await sees(p, /^Aceptar 3 · tu parte 43,65/), 'el botón dice cuántos y tu parte exacta');
  await look(p, 'aceptar-varios');
  await visible(p.getByRole('button', { name: /^Aceptar 3/ })).click();
  check(await sees(p, /Aceptados 2\. Sin aceptar 1/), 'lo que ha cambiado no se acepta y se dice');
  check(
    q(
      `select string_agg(description, ',' order by description) from expenses where group_id='${g}' and status='accepted' and description not like 'Cosa%'`,
    ) === 'Café,Luz',
    'en la base, aceptados solo los dos que no han cambiado',
  );
  await look(p, 'aceptar-parcial');

  console.log('\n== Recurrentes');
  const a = await open(b, 'ana@prueba.es');
  await a.goto(`${BASE}/grupos/${g}/recurrentes`);
  await button(a, 'Nuevo recibo fijo').click();
  await field(a, 'Concepto').fill('Alquiler');
  await field(a, 'Importe').fill('900,01');
  await visible(a.getByRole('radio', { name: 'Por porcentaje' }))
    .last()
    .click();
  await field(a, '% de Ana').fill('70');
  await field(a, '% de Bruno').fill('20');
  await button(a, 'Guardar').click();
  check(await sees(a, /no llegan a 100.*falta 10/), 'si no suma 100 %, lo dice');
  check(q(`select count(*) from recurring_expenses where group_id='${g}'`) === '0', 'y no se guarda');
  await field(a, '% de Bruno').fill('30');
  check(await sees(a, /Ana 630,01.*Bruno 270,00/), 'enseña las partes al céntimo');
  await look(a, 'recurrente-70-30');
  await button(a, 'Guardar').click();
  await a.waitForTimeout(1500);
  q(`update recurring_expenses set next_on = current_date where group_id='${g}'`);
  as(anaId, `select public.generar_recurrentes('${g}')`);
  check(
    q(`select string_agg(s.amount_cents::text, ',' order by s.amount_cents) from expense_shares s
       join expenses e on e.id = s.expense_id where e.group_id='${g}' and e.description='Alquiler'`) === '27000,63001',
    'el gasto que crea el servidor lleva 630,01 € y 270,00 €, lo mismo que se enseñó',
  );
  // Quien paga sale del grupo: la regla se para sola y se avisa.
  q(`update group_members set left_at = now() where id = '${ana}';
     update recurring_expenses set next_on = current_date where group_id='${g}';`);
  as(brunoId, `select public.generar_recurrentes('${g}')`);
  await p.goto(`${BASE}/grupos/${g}`);
  check(await sees(p, /se ha parado/), 'el grupo avisa de que un recurrente se ha parado');
  await look(p, 'recurrente-parado');
  q(`update group_members set left_at = null where id = '${ana}'`);

  console.log('\n== Recibo');
  await a.goto(`${BASE}/grupos/${g}/gasto/${compra}`);
  const [chooser] = await Promise.all([a.waitForEvent('filechooser'), visible(a.getByText(/PDF/)).last().click()]);
  await chooser.setFiles({ name: 'factura.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
  check(await sees(a, 'Ver tique'), 'un PDF queda adjunto');
  check(/\.pdf$/.test(q(`select receipt_path from expenses where id='${compra}'`)), 'y se guarda como PDF');
  await look(a, 'recibo-pdf');
  const [tab] = await Promise.all([a.context().waitForEvent('page'), visible(a.getByText('Ver tique')).last().click()]);
  await tab.waitForURL(/sign/);
  check(/RECIBO DE PRUEBA/.test(await tab.content()), 'el recibo se abre en otra pestaña');
  await tab.close();
  const remove = visible(a.getByText('Borrar tique', { exact: true })).last();
  await remove.click();
  await a.waitForTimeout(700);
  check(q(`select receipt_path is not null from expenses where id='${compra}'`) === 't', 'el primer toque solo avisa');
  await visible(a.getByText('Pulsa otra vez para borrarlo')).last().click();
  await a.waitForTimeout(1500);
  check(q(`select receipt_path is null from expenses where id='${compra}'`) === 't', 'el segundo lo borra');

  console.log('\n== Correo e idioma');
  await a.goto(`${BASE}/ajustes`);
  await visible(a.getByText('Cambiar correo')).last().click();
  await a.waitForURL(/correo/);
  await field(a, 'Correo nuevo').fill('ANA@prueba.es');
  await button(a, 'Enviar enlace').click();
  check(await sees(a, 'Ese ya es tu correo.'), 'el mismo correo no se envía');
  await field(a, 'Correo nuevo').fill('ana.nueva@prueba.es');
  await button(a, 'Enviar enlace').click();
  check(await sees(a, /Hasta entonces sigues entrando con ana@prueba\.es/), 'no dice que ya ha cambiado');
  await look(a, 'correo');
  await a.goto(`${BASE}/ajustes`);
  await visible(a.getByRole('radio', { name: 'English' }))
    .last()
    .click();
  check(await sees(a, 'Settings', 25000), 'el idioma cambia al elegirlo');
  await look(a, 'idioma');
  await a.reload();
  check(await sees(a, 'Settings', 25000), 'y se recuerda');

  for (const [n, x] of Object.entries({ ana: a, bruno: p }))
    check(!x.errors.length, `sin errores (${n}) ${x.errors[0] ?? ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((err) => {
  console.log('FALLA paso interrumpido: ' + err.message);
  process.exit(1);
});

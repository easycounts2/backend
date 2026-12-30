// Apuntar en segundos y repartir al céntimo: capa rápida, ajuste plegado, cosas, recálculo, deshacer y sin conexión.
// Se lanza después de red-mala.cjs (ver run.sh); usa las cuentas de Ana y Bruno que deja flow.cjs.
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
const visible = (l) => l.filter({ visible: true });
const button = (p, name) => visible(p.getByRole('button', { name, exact: true })).last();
const field = (p, name) => visible(p.getByLabel(name, { exact: true })).last();
const radio = (p, name) => visible(p.getByRole('radio', { name, exact: true })).last();
/** La cara de alguien en «Para»: la misma persona está también en «Pagó», como opción única. */
const face = (p, name) => visible(p.getByRole('checkbox', { name, exact: true })).first();
const sees = (p, t, timeout = 12000) =>
  visible(p.getByText(t))
    .first()
    .waitFor({ timeout })
    .then(
      () => true,
      () => false,
    );

(async () => {
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [anaId, brunoId] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const g = q(`set request.jwt.claim.sub = '${anaId}'; select public.crear_grupo('Repartos', 'viaje')`)
    .split('\n')
    .pop();
  q(`insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${brunoId}', 'Bruno', 'member');
     insert into group_members (group_id, display_name, role) values ('${g}', 'Carla', 'member')`);
  /** Las partes de un gasto, por nombre, y cómo quedó. */
  const parts = (what) =>
    q(`select string_agg(m.display_name || ' ' || s.amount_cents, ', ' order by m.display_name) || ' = ' || e.amount_cents || ' ' || e.split
       from expenses e join expense_shares s on s.expense_id = e.id join group_members m on m.id = s.member_id
       where e.group_id = '${g}' and e.description = '${what}' and e.deleted_at is null group by e.id`);
  const alive = (what) =>
    q(`select count(*) from expenses where group_id = '${g}' and description = '${what}' and deleted_at is null`);

  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  ctx.setDefaultTimeout(12000);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(BASE + '/acceso');
  await p.getByLabel('Correo').first().fill('ana@prueba.es');
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.waitForURL((u) => !u.pathname.includes('acceso'));

  const form = async (amount, what) => {
    await p.goto(`${BASE}/grupos/${g}/gasto/nuevo`);
    await field(p, 'Importe').waitFor();
    if (amount) await field(p, 'Importe').fill(amount);
    if (what) await field(p, 'Concepto').fill(what);
  };
  const save = async () => {
    await button(p, 'Guardar gasto').click();
    await p.waitForURL((u) => !u.pathname.includes('nuevo'));
  };
  const look = async (name) => {
    await p.waitForTimeout(900);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/repartos-${name}.png` });
    const v = await audit(p);
    check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
  };

  console.log('\n== Lo habitual, en segundos');
  await p.goto(`${BASE}/grupos/${g}`);
  await visible(p.getByRole('button', { name: 'Añadir gasto' }))
    .last()
    .waitFor();
  const t0 = Date.now();
  await visible(p.getByRole('button', { name: 'Añadir gasto' }))
    .last()
    .click();
  await field(p, 'Importe').waitFor();
  await p.waitForTimeout(400); // el teclado sube y el campo ya tiene el foco
  await p.keyboard.type('84,20', { delay: 250 });
  await button(p, 'Guardar gasto').click();
  await p.waitForURL((u) => !u.pathname.includes('nuevo'));
  const ms = Date.now() - t0;
  check(
    ms < 10000,
    `de «+» a guardado: dos toques y el importe, ${(ms / 1000).toFixed(1)} s tecleando a 4 cifras por segundo`,
  );
  check(
    parts('Gasto') === 'Ana 2807, Bruno 2807, Carla 2806 = 8420 equal',
    `hoy, pagas tú, todos, iguales (${parts('Gasto')})`,
  );
  check(await sees(p, 'Guardado. Cuenta cuando lo acepten.'), 'dice que aún no cuenta');
  await look('guardado');

  console.log('\n== Deshacer');
  await button(p, 'Deshacer').click();
  check(await sees(p, 'Deshecho. El gasto ya no está.'), 'se deshace en un toque');
  check(alive('Gasto') === '0', 'el gasto ya no está en el grupo');
  check(
    q(`select count(*) from expenses where group_id = '${g}' and description = 'Gasto' and deleted_at is not null`) ===
      '1',
    'y queda en el historial como borrado, no desaparece',
  );
  await form('9,99', 'Alojamiento');
  await button(p, 'Fecha, repetir y más').click();
  await visible(p.getByRole('switch', { name: 'Gasto recurrente' }))
    .last()
    .click();
  await button(p, 'Guardar y repetir cada mes').click();
  await p.waitForURL((u) => !u.pathname.includes('nuevo'));
  await button(p, 'Deshacer').click();
  await sees(p, 'Deshecho. El gasto ya no está.');
  check(
    alive('Alojamiento') === '0' &&
      q(`select count(*) from recurring_expenses where group_id = '${g}' and deleted_at is null`) === '0',
    'si se repetía, tampoco vuelve solo el mes que viene',
  );

  console.log('\n== Para quién');
  await form('10', 'Taxi');
  await button(p, 'Quitar a todos').click();
  check(await sees(p, 'Elige al menos una persona para repartir.'), 'sin nadie, lo dice');
  await button(p, 'Guardar gasto').click();
  await p.waitForTimeout(500);
  check(alive('Taxi') === '0', 'y no guarda');
  await button(p, 'Elegir a todos').click();
  await face(p, 'Carla').click();
  await save();
  check(parts('Taxi') === 'Ana 500, Bruno 500 = 1000 equal', `solo entre dos (${parts('Taxi')})`);

  console.log('\n== Recálculo en vivo');
  await form('84,20', 'Compra');
  await button(p, 'Ajustar reparto').click();
  check(await sees(p, /84,20.€ ÷ 3 = 28,06.€\. Sobran 2 céntimos/), 'la cuenta y el redondeo están a la vista');
  await radio(p, 'Importe fijo').click();
  await field(p, 'Parte de Ana').fill('40');
  check((await field(p, 'Parte de Bruno').inputValue()) === '22,10', 'al escribir una parte, las demás se ajustan');
  await field(p, 'Parte de Bruno').fill('30,01');
  check((await field(p, 'Parte de Carla').inputValue()) === '14,19', 'lo escrito a mano no se mueve');
  await field(p, 'Importe').fill('100');
  check((await field(p, 'Parte de Carla').inputValue()) === '29,99', 'al cambiar el total, lo recoge quien no se tocó');
  await field(p, 'Parte de Ana').fill('90');
  await look('ajustar');
  check(await sees(p, /pasan del total|sobran/), 'si se pasa, dice cuánto sobra');
  await field(p, 'Parte de Ana').fill('40');
  await save();
  check(parts('Compra') === 'Ana 4000, Bruno 3001, Carla 2999 = 10000 exact', `al céntimo (${parts('Compra')})`);

  console.log('\n== Por cosas');
  await form('', 'Cena');
  await button(p, 'Ajustar reparto').click();
  await radio(p, 'Cosas').click();
  await field(p, 'Cosa 1').fill('Vino');
  await field(p, 'Precio de la cosa 1').fill('12,51');
  await visible(p.getByRole('group', { name: 'Para quién es Vino' }).getByRole('checkbox', { name: 'Tú' })).click();
  await visible(p.getByRole('group', { name: 'Para quién es Vino' }).getByRole('checkbox', { name: 'Bruno' })).click();
  await button(p, 'Añadir otra').click();
  await field(p, 'Cosa 2').fill('Pan');
  await field(p, 'Precio de la cosa 2').fill('3');
  check((await field(p, 'Importe').inputValue()) === '15,51', 'el total sale de las cosas');
  await field(p, 'Importe').fill('16,51');
  check(await sees(p, /Quedan 1,00.€/), 'con otro total, dice lo que queda y cómo se reparte');
  await look('cosas');
  await field(p, 'Importe').fill('5');
  check(await sees(p, /cuestan más que el gasto/), 'si no caben en el total, no deja guardarlo a medias');
  await field(p, 'Importe').fill('16,51');
  await save();
  const dinner = parts('Cena');
  const cents = dinner.match(/\d+/g).map(Number);
  check(
    cents[0] + cents[1] + cents[2] === 1651 && Math.abs(cents[0] - cents[1]) <= 1 && [133, 134].includes(cents[2]),
    `suma el total y cada uno paga lo suyo (${dinner})`,
  );
  const id = q(`select id from expenses where group_id = '${g}' and description = 'Cena'`);
  const note = () => q(`select coalesce(note, '') from expenses where id = '${id}'`).replace(/[\u00a0\u202f]/g, ' ');
  check(
    note() === 'Desglose: Vino 12,51 € (Ana, Bruno) · Pan 3,00 € (todos)',
    `quien acepta ve el desglose (${note()})`,
  );
  await p.goto(`${BASE}/grupos/${g}/gasto/nuevo?expenseId=${id}`);
  await p.waitForFunction(() => document.querySelector('input[aria-label="Concepto"]')?.value === 'Cena');
  await field(p, 'Concepto').fill('Cena del viernes');
  await button(p, 'Guardar cambios').click();
  await p.waitForURL((u) => !u.pathname.includes('nuevo'));
  check(note().startsWith('Desglose: Vino'), 'cambiar el nombre no toca el desglose');
  await p.goto(`${BASE}/grupos/${g}/gasto/nuevo?expenseId=${id}`);
  await p.waitForFunction(() => document.querySelector('input[aria-label="Concepto"]')?.value === 'Cena del viernes');
  await radio(p, 'Iguales').click();
  await button(p, 'Guardar cambios').click();
  await p.waitForURL((u) => !u.pathname.includes('nuevo'));
  check(note() === '', 'cambiar el reparto quita un desglose que ya no es verdad');

  console.log('\n== Sin conexión');
  await form('7,50', 'Peaje sin red');
  const photo = await p.screenshot({ type: 'jpeg', clip: { x: 0, y: 0, width: 40, height: 40 } });
  await p.route('**/ocr/**', (r) => r.abort());
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), button(p, 'Leer un tique').click()]);
  await chooser.setFiles({ name: 'tique.jpg', mimeType: 'image/jpeg', buffer: photo });
  check(await sees(p, 'Adjuntar esta foto como tique', 30000), 'aunque no se pueda leer, la foto se adjunta');
  await p.route('**/rest/v1/**', (r) => r.abort('internetdisconnected'));
  await save();
  check(
    await sees(p, /Sin conexión\. Queda en este dispositivo.*la foto/),
    'dice que espera en el móvil y que la foto no va con él',
  );
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/repartos-sin-red.png` });
  await button(p, 'Deshacer').click();
  await p.waitForTimeout(600);
  await p.unroute('**/rest/v1/**');
  await p.goto(`${BASE}/grupos/${g}`);
  await p.waitForTimeout(2500);
  check(alive('Peaje sin red') === '0', 'deshecho sin red, no se envía al volver');

  check(!errors.length, `sin errores en la página ${errors[0] ?? ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((err) => {
  console.log('FALLA paso interrumpido: ' + err.message);
  process.exit(1);
});

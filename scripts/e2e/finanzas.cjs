// Finanzas personales dentro de «Yo»: apuntar lo que entra y lo que sale, un fijo que cambia sin tocar el pasado, una
// vez distinta, límites, metas, deshacer, y que Bruno no vea nada. Usa las cuentas de Ana y Bruno que deja flow.cjs.
// Las cifras se comprueban contra la base, no solo en pantalla.
const { chromium, devices, BASE, audit, menu } = require('./lib.cjs');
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
const visible = (l) => l.filter({ visible: true });
const button = (p, name) => visible(p.getByRole('button', { name, exact: true })).last();
const field = (p, name) => visible(p.getByLabel(name, { exact: true })).last();
const radio = (p, name) => visible(p.getByRole('radio', { name, exact: true })).last();
const tab = (p, name) => visible(p.getByRole('tab', { name, exact: true })).last();
const sees = (p, t, timeout = 12000) =>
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
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/finanzas-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}
const two = (n) => String(n).padStart(2, '0');
const es = (d) => `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
const iso = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

(async () => {
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [ana, bruno] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const rows = (table, cols, who = ana) =>
    q(`select ${cols} from private.${table} where user_id = '${who}' order by created_at, id`);
  const b = await chromium.launch();
  const p = await open(b, 'ana@prueba.es');
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth(), 1);

  console.log('\n== Desde «Yo»');
  await visible(menu(p)).last().click();
  await p.waitForURL(/\/perfil$/);
  await visible(p.getByRole('button', { name: /^Tu dinero\./ })).click();
  await p.waitForURL(/\/finanzas$/);
  check(await sees(p, 'Solo lo ves tú. Nadie de tus grupos puede ver nada de esto.'), 'dice quién lo ve');
  check(await sees(p, 'Apunta lo que entra y verás lo que te queda.'), 'sin ingresos no inventa lo que queda');
  await look(p, 'sin-ingresos');

  console.log('\n== Lo que entra, cada mes');
  await button(p, 'Apuntar lo que entra').click();
  await button(p, 'Guardar').click();
  check(await sees(p, 'Escribe un importe mayor que cero'), 'sin importe no guarda y dice por qué');
  await field(p, 'Importe').fill('20000');
  await field(p, 'Concepto').fill('Nómina');
  await field(p, 'Primera vez').fill(es(first));
  await look(p, 'apunte');
  await button(p, 'Guardar').click();
  await p.waitForURL(/\/finanzas(\?.*)?$/);
  check(await sees(p, /^Te quedan /), 'ahora sí dice lo que queda');
  check(rows('my_fixed', 'kind, amount_cents, every') === 'ingreso|2000000|mes', 'un solo fijo en la base');

  console.log('\n== Un gasto suelto, con doble toque');
  await button(p, 'Apuntar algo mío').click();
  await field(p, 'Importe').fill('59,90');
  await field(p, 'Concepto').fill('Zapatos');
  await button(p, 'Guardar').dblclick();
  await p.waitForURL(/\/finanzas(\?.*)?$/);
  check(rows('my_entries', 'concept, amount_cents, category') === 'Zapatos|5990|ropa', 'uno solo, con su categoría');
  // La cifra de la pantalla, contra la cuenta hecha en la base con su parte de los grupos.
  const share = Number(
    q(`select coalesce(sum(s.amount_cents), 0) from expense_shares s join expenses e on e.id = s.expense_id
       join group_members m on m.id = s.member_id join groups g on g.id = e.group_id
       where m.user_id = '${ana}' and m.left_at is null and e.status = 'accepted' and e.deleted_at is null
         and g.currency = 'EUR' and date_trunc('month', e.spent_at) = date_trunc('month', current_date)`),
  );
  const spent = visible(p.getByRole('button', { name: /^Gastado, / })).last();
  await spent.waitFor();
  const cents = (s) => Number(s.replace(/[^\d,-]/g, '').replace(',', '')) || 0;
  const label = (await spent.getAttribute('aria-label')).replace('Gastado, ', '').replace(/, \d+ apuntes?$/, '');
  check(cents(label) === share + 5990, `gastado = su parte aceptada + lo suyo (${label}; ${share + 5990} céntimos)`);
  await spent.click();
  check(await sees(p, 'Zapatos'), 'la cifra se abre y enseña de qué está hecha');
  await look(p, 'mes');

  console.log('\n== Editar, borrar y deshacer');
  await visible(p.getByRole('button', { name: /^Zapatos, / }))
    .last()
    .click();
  await field(p, 'Importe').fill('60');
  await button(p, 'Guardar').click();
  await p.waitForURL(/\/finanzas(\?.*)?$/);
  check(rows('my_entries', 'amount_cents') === '6000', 'editado');
  await p.goto(`${BASE}/finanzas/apunte?id=${rows('my_entries', 'id')}`);
  await button(p, 'Borrar').click();
  check(await sees(p, 'Borrado.'), 'avisa');
  check(rows('my_entries', 'id') === '', 'borrado en la base');
  await button(p, 'Deshacer').click();
  await p.waitForTimeout(1200);
  check(rows('my_entries', 'concept, amount_cents') === 'Zapatos|6000', 'deshacer lo devuelve igual');
  await visible(p.getByRole('button', { name: /^Gastado, / }))
    .last()
    .click();
  check(await sees(p, 'Zapatos'), 'y la lista de debajo lo enseña sin recargar');

  console.log('\n== Un fijo que sube: el pasado no cambia');
  const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  await p.goto(`${BASE}/finanzas/apunte?cada=mes`);
  await field(p, 'Importe').fill('30');
  await field(p, 'Concepto').fill('Gimnasio');
  await field(p, 'Primera vez').fill(es(start));
  await button(p, 'Guardar').click();
  await p.waitForURL(/\/finanzas(\?.*)?$/);
  const gym = q(`select id from private.my_fixed where concept = 'Gimnasio' and user_id = '${ana}'`);
  await p.goto(`${BASE}/finanzas/apunte?fijo=${gym}&dia=${iso(first)}`);
  await radio(p, 'Desde ahora').click();
  await field(p, 'Importe').fill('35');
  await button(p, 'Guardar').click();
  await p.waitForURL(/\/finanzas(\?.*)?$/);
  const both = q(
    `select amount_cents || ':' || (ends_on is null) from private.my_fixed where concept = 'Gimnasio' order by created_at`,
  );
  check(both === '3000:false\n3500:true', `el de antes acaba y sigue el nuevo (${both.replace('\n', ' ')})`);
  const newer = q(`select id from private.my_fixed where concept = 'Gimnasio' and ends_on is null`);
  await p.goto(`${BASE}/finanzas/apunte?fijo=${newer}&dia=${iso(first)}`);
  await field(p, 'Importe').fill('20');
  await look(p, 'una-vez');
  await button(p, 'Guardar').click();
  await p.waitForURL(/\/finanzas(\?.*)?$/);
  check(
    rows('my_entries', `coalesce(fixed_on::text, '-'), amount_cents`).includes(`${iso(first)}|2000`),
    'solo esa vez',
  );
  await tab(p, 'Fijos').click();
  check(await sees(p, /^Tus fijos son /), 'los fijos, al mes');
  await look(p, 'fijos');
  await p.goto(`${BASE}/finanzas/apunte?fijo=${newer}`);
  await button(p, 'Ya no se repite').click();
  check(await sees(p, 'Ya no se repite. Lo anterior sigue contado.'), 'se para y lo dice');

  console.log('\n== Límites y metas');
  await p.goto(`${BASE}/finanzas?ver=limites`);
  await visible(p.getByRole('button', { name: /^Poner límite en Ropa\./ }))
    .last()
    .click();
  await field(p, 'Límite al mes en ropa').fill('50');
  await button(p, 'Guardar').click();
  check(await sees(p, /10,00.€ por encima/), 'pasarse se dice con palabras');
  await look(p, 'limites');
  await tab(p, 'Metas').click();
  await button(p, 'Nueva meta').click();
  await field(p, 'Para qué').fill('Colchón');
  await field(p, 'Cuánto hace falta').fill('1000');
  await button(p, 'Guardar meta').click();
  await button(p, 'Apartar').click();
  await field(p, 'Importe').fill('250');
  await button(p, 'Apartar').click();
  check(await sees(p, /^250\s€ de 1\.000\s€$/), 'apartado');
  await button(p, 'Sacar').click();
  await field(p, 'Importe').fill('251');
  check(await sees(p, 'No puedes sacar más de lo que hay'), 'no se saca más de lo que hay');
  await button(p, 'Cancelar').click();
  await look(p, 'metas');
  await tab(p, 'Año').click();
  await look(p, 'ano');

  console.log('\n== Sin red y con error');
  await p.goto(`${BASE}/finanzas`);
  await sees(p, /^Te quedan /);
  await p.route('**/rpc/mis_finanzas*', (r) => r.fulfill({ status: 500, body: '{"message":"fallo de prueba"}' }));
  await p.reload();
  check(
    await visible(p.getByRole('button', { name: 'Reintentar' }))
      .last()
      .waitFor()
      .then(
        () => true,
        () => false,
      ),
    'si falla, lo dice y deja reintentar',
  );
  await p.unroute('**/rpc/mis_finanzas*');
  await button(p, 'Reintentar').click();
  check(await sees(p, /^Te quedan /), 'reintentar lo arregla');
  await p.goto(`${BASE}/finanzas/apunte?id=00000000-0000-4000-8000-000000000000`);
  check(await sees(p, /^Ese apunte ya no existe/), 'un enlace a algo borrado no deja encerrada');

  console.log('\n== Bruno no ve nada de Ana');
  const other = await open(b, 'bruno@prueba.es');
  const seen = [];
  other.on('response', async (r) => {
    if (r.url().includes('/rest/v1/')) seen.push(await r.text().catch(() => ''));
  });
  await other.goto(`${BASE}/finanzas`);
  await sees(other, 'Solo lo ves tú. Nadie de tus grupos puede ver nada de esto.');
  await other.goto(`${BASE}/finanzas/apunte?fijo=${newer}`);
  check(await sees(other, /^Ese apunte ya no existe/), 'con el enlace de Ana, tampoco');
  await other.goto(BASE);
  await other.waitForTimeout(1500);
  check(
    seen.length > 0 && !seen.some((x) => /Nómina|Gimnasio|Zapatos|Colchón/.test(x)),
    `nada en ${seen.length} respuestas del servidor`,
  );
  check(rows('my_entries', 'id', bruno) === '', 'Bruno no tiene apuntes');

  const errors = [...p.errors, ...other.errors];
  check(!errors.length, `sin errores de página ${errors.join(' | ')}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLOS` : '\nTODO BIEN');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  console.log('FALLA ' + e.message);
  process.exit(1);
});

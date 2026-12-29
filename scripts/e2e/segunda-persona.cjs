// La segunda persona, cronometrada: Ana invita y Bruno entra SIN cuenta, con los dos móviles a la vez.
// Dos casos: enlace directo (piso) y con aprobación (coparentalidad). Cuenta toques, campos y pantallas,
// y mide de «Bruno abre el enlace» a «los dos ven el grupo con los dos dentro».
//
// RITMO=1 añade pausas de persona (leer, buscar el botón, escribir). Es una ESTIMACIÓN: el objetivo de
// menos de 2 minutos solo se da por cumplido con personas reales en móviles reales (docs/PRUEBA_DOS_PERSONAS.md).
// VIDEO=<carpeta> graba las dos pantallas. Se lanza después de flow.cjs (ver run.sh).
const { adult, chromium, devices, BASE, audit } = require('./lib.cjs');
const { execSync } = require('child_process');

const LIMIT = 120;
const human = process.env.RITMO === '1';
const READ = human ? 3500 : 0; // leer una pantalla nueva
const TAP = human ? 1200 : 0; // encontrar el botón y pulsarlo
const KEY = human ? 280 : 0; // por letra, tecleando en el móvil
const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};
const q = (sql) => execSync(`PGPASSWORD=postgres psql -h localhost -U postgres rest -Atc "${sql}"`).toString().trim();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function phone(b, name) {
  const dir = process.env.VIDEO;
  const ctx = await b.newContext({
    ...devices['iPhone 13'],
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    ...(dir ? { recordVideo: { dir: `${dir}/${name}`, size: { width: 390, height: 664 } } } : {}),
  });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('response', (r) => r.status() >= 400 && p.errors.push(`${r.status()} ${r.url().split('?')[0]}`));
  p.on('pageerror', (e) => p.errors.push(e.message));
  p.on(
    'console',
    (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && p.errors.push(m.text().slice(0, 200)),
  );
  p.count = { toques: 0, campos: 0, pantallas: 0 };
  p.screen = async (sel) => {
    await sel.first().waitFor({ timeout: 20000 });
    p.count.pantallas++;
    await wait(READ);
  };
  p.tap = async (sel) => {
    await wait(TAP);
    await sel.click();
    p.count.toques++;
  };
  p.write = async (sel, text) => {
    await wait(TAP);
    await sel.click();
    await p.keyboard.type(text, { delay: KEY });
    p.count.toques++;
    p.count.campos++;
  };
  return p;
}
const button = (p, name) => p.getByRole('button', { name, exact: true });

async function group(ana, kind, name) {
  await ana.goto(BASE + '/grupos/nuevo');
  await ana.getByRole('radio', { name: kind, exact: true }).click();
  await ana.getByLabel('Nombre del grupo').last().fill(name);
  await button(ana, 'Crear grupo').last().click();
  await ana.waitForURL(/\/grupos\/[0-9a-f-]{36}/);
  return q(`select id from groups where name = '${name}'`);
}

(async () => {
  const b = await chromium.launch();
  const stamp = Date.now();
  const free = (n) => (q(`select count(*) from groups where name = '${n}'`) === '0' ? n : `${n} ${stamp}`);
  const ana = await phone(b, 'ana');
  await ana.goto(BASE + '/registro');
  await ana.getByLabel('Nombre').first().fill('Ana');
  await ana
    .getByLabel(/correo/i)
    .first()
    .fill(`ana${stamp}@prueba.es`);
  await ana
    .getByLabel(/contraseña/i)
    .first()
    .fill('Contrasena-segura-1');
  await adult(ana).click();
  await button(ana, 'Crear cuenta').click();
  await ana.waitForURL(/primer-grupo/, { timeout: 30000 });

  for (const c of [
    { kind: 'Piso compartido', name: 'Piso Malasaña', approval: false, who: 'Bruno' },
    { kind: 'Coparentalidad', name: 'Las niñas', approval: true, who: 'Marta' },
  ]) {
    c.name = free(c.name);
    console.log(`\n== ${c.kind}: ${c.approval ? 'con aprobación' : 'enlace directo'}`);
    const id = await group(ana, c.kind, c.name);
    ana.count = { toques: 0, campos: 0, pantallas: 0 };
    const inside = () => q(`select count(*) from group_members where group_id = '${id}' and left_at is null`);

    let t = Date.now();
    await ana.goto(`${BASE}/grupos/${id}/invitar`);
    await ana.screen(button(ana, 'Crear enlace'));
    await ana.tap(button(ana, 'Crear enlace'));
    await ana.getByRole('img', { name: /Código QR/ }).waitFor();
    const making = (Date.now() - t) / 1000;
    const token = (await ana.content()).match(/\/unirse\/([\w-]+)/)[1];

    // Desde aquí corre el reloj de la segunda persona.
    const guest = await phone(b, c.who.toLowerCase());
    t = Date.now();
    await guest.goto(`${BASE}/unirse/${token}`);
    const act = button(guest, c.approval ? 'Pedir entrar' : 'Unirme al grupo');
    await guest.screen(act);
    const seen = (Date.now() - t) / 1000;
    if (process.env.SHOTS) await guest.screenshot({ path: `${process.env.SHOTS}/segunda-${c.who}-1.png` });
    if (!human) {
      await guest.waitForTimeout(600); // el fundido de entrada ya ha acabado
      const v = await audit(guest);
      check(
        !v.length,
        `la pantalla de entrada no tiene incidencias de accesibilidad ${v.length ? JSON.stringify(v) : ''}`,
      );
      check(
        await act.evaluate((e) => e.getBoundingClientRect().bottom <= window.innerHeight),
        'el botón se ve sin desplazar la pantalla',
      );
      t = Date.now() - seen * 1000; // la auditoría no cuenta
    }
    check(
      await adult(guest).evaluate((e) => {
        const r = e.getBoundingClientRect();
        return e.contains(document.elementFromPoint(r.x + 12, r.y + r.height / 2));
      }),
      'la casilla de la edad se ve sin desplazar la pantalla y nada la tapa',
    );
    await guest.write(guest.getByLabel('Tu nombre'), c.who);
    await guest.tap(adult(guest));
    await guest.tap(act);
    if (c.approval) {
      await guest.getByText('Petición enviada').waitFor();
      check(inside() === '1', 'con aprobación, el enlace no basta');
      // Ana no toca nada: la petición aparece en la pantalla del código.
      await ana.screen(ana.getByText(`${c.who} quiere entrar`));
      if (process.env.SHOTS) await ana.screenshot({ path: `${process.env.SHOTS}/segunda-Ana-peticion.png` });
      await ana.tap(button(ana, 'Dejar entrar'));
    }
    const both = Promise.all([
      guest.waitForURL(new RegExp(`/grupos/${id}`), { timeout: 20000 }),
      ana.getByText(`${c.who} ya está dentro`).waitFor({ timeout: 20000 }),
    ]);
    await both;
    await guest.getByText(c.name).filter({ visible: true }).first().waitFor();
    const total = (Date.now() - t) / 1000;
    if (process.env.SHOTS) {
      await ana.waitForTimeout(1200);
      await ana.screenshot({ path: `${process.env.SHOTS}/segunda-Ana-dentro-${c.who}.png` });
      await guest.screenshot({ path: `${process.env.SHOTS}/segunda-${c.who}-2.png` });
    }
    check(inside() === '2', 'los dos están dentro');
    check(
      q(`select display_name from group_members where group_id = '${id}' order by joined_at desc limit 1`) === c.who,
      `aparece como «${c.who}», no como «Invitado»`,
    );
    check(total < LIMIT, `${human ? 'ritmo de persona (estimado)' : 'sin pausas'}: ${total.toFixed(1)} s`);
    // Con el grupo activo: lo que ve y puede hacer quien ha entrado sin cuenta.
    check(
      (await button(guest, 'Añadir gasto').filter({ visible: true }).count()) === 0,
      'no se le ofrece apuntar un gasto que el servidor le rechazaría',
    );
    if (!c.approval) {
      await ana.goto(`${BASE}/grupos/${id}/gasto/nuevo`);
      await ana.locator('input[aria-label="Importe"]').last().fill('20');
      await ana.locator('input[aria-label="Concepto"]').last().fill('Pan y leche');
      await button(ana, 'Guardar gasto').last().click();
      await ana.waitForURL(new RegExp(`/grupos/${id}/?$`), { timeout: 15000 }).catch(() => {});
      await guest.goto(`${BASE}/grupos/${id}`);
      await guest.getByText('Pan y leche').filter({ visible: true }).first().click();
      if (process.env.SHOTS) await guest.waitForTimeout(1500);
      if (process.env.SHOTS) await guest.screenshot({ path: `${process.env.SHOTS}/segunda-${c.who}-3.png` });
      // Con el gasto abierto en su móvil, Ana lo cambia de 20 € a 90 €: aceptar lo que vio no puede valer.
      q(
        `with u as (select e.id, e.group_id, e.created_by, set_config('request.jwt.claims', json_build_object('sub', e.created_by)::text, false) from expenses e where e.group_id = '${id}'), p as (select jsonb_agg(jsonb_build_object('member_id', x.member_id, 'amount_cents', 9000)) j from expense_payers x join u on u.id = x.expense_id), s as (select jsonb_agg(jsonb_build_object('member_id', x.member_id, 'amount_cents', 4500)) j from expense_shares x join u on u.id = x.expense_id) select guardar_gasto(u.group_id, 'Pan y leche', 9000, p.j, s.j, p_expense => u.id) from u, p, s`,
      );
      await button(guest, 'Aceptar').last().click();
      const changed = guest.getByText('Este gasto ha cambiado desde que lo abriste').filter({ visible: true }).first();
      await changed.waitFor({ timeout: 8000 }).catch(() => {});
      const seenNotice = await changed
        .evaluate((e) => {
          const r = e.getBoundingClientRect();
          return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        })
        .catch(() => false);
      if (process.env.SHOTS) {
        await guest.waitForTimeout(1200);
        await guest.screenshot({ path: `${process.env.SHOTS}/segunda-${c.who}-4-cambiado.png` });
      }
      check(seenNotice, 'si el gasto cambió, el aviso se lee entero y no queda tapado');
      check(q(`select status from expenses where group_id = '${id}'`) === 'pending', 'y no se acepta lo que no vio');
      guest.errors = guest.errors.filter((e) => !/^400 .*decidir_gasto/.test(e));
      await guest.getByText('45,00').filter({ visible: true }).first().waitFor({ timeout: 8000 });
      await button(guest, 'Aceptar').last().click();
      await guest.waitForTimeout(1500);
      check(
        q(`select status from expenses where group_id = '${id}'`) === 'accepted',
        'acepta su primer gasto sin haber creado cuenta',
      );
    }
    check(guest.errors.length === 0, `sin errores en su consola ${guest.errors[0] ?? ''}`);
    console.log('     quien entra ', JSON.stringify(guest.count));
    console.log('     quien invita', JSON.stringify(ana.count), `y ${making.toFixed(1)} s hasta tener el código`);
    await guest.waitForTimeout(human ? 1500 : 0);
    await guest.context().close();
  }
  check(ana.errors.length === 0, `sin errores en la consola de Ana ${ana.errors[0] ?? ''}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
})().catch((e) => {
  console.log('FALLA paso interrumpido: ' + e.message);
  process.exit(1);
});

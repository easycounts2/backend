// Denuncias y personas sin cuenta. Cerrado no se ve nada. Abierto: Bruno denuncia un gasto sin que Ana lo note, consulta
// la respuesta con la referencia, se oculta el texto sin mover el saldo, y una cuenta bloqueada mira pero no cambia.
const { execSync } = require('child_process');
const { audit, BASE, chromium, person } = require('./lib.cjs');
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
const button = (p, name) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
const shown = (p, text) => p.getByText(text).filter({ visible: true }).last();
const seen = (l) =>
  l.waitFor({ timeout: 15000 }).then(
    () => true,
    () => false,
  );
async function look(p, name) {
  await p.waitForTimeout(700);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/denuncias-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}

(async () => {
  const b = await chromium.launch();
  const mail = (n) => `${n}${Date.now()}@prueba.es`;
  const [ana, bruno] = [mail('ana'), mail('bruno')];
  for (const [email, name] of [
    [ana, 'Ana'],
    [bruno, 'Bruno'],
  ]) {
    await fetch('http://localhost:9000/auth/v1/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'Contrasena-segura-1',
        data: { display_name: name, terms_accepted: true, adult_confirmed: true, consent_version: 'prueba' },
      }),
    });
  }
  const uid = (x) => q(`select id from auth.users where email = '${x}'`);
  const [anaId, brunoId] = [uid(ana), uid(bruno)];
  const as = (id, sql) => q(`set request.jwt.claim.sub = '${id}'; ${sql}`).split('\n').pop();
  const g = as(anaId, "select public.crear_grupo('Piso', 'piso')");
  q(`insert into group_members (group_id, user_id, display_name) values ('${g}', '${brunoId}', 'Bruno')`);
  const m = (u) => q(`select id from group_members where group_id = '${g}' and user_id = '${u}'`);
  const half = (u) => ({ member_id: m(u), amount_cents: 1050 });
  const e = as(
    anaId,
    `select public.guardar_gasto('${g}', 'Un insulto feo', 2100, '${JSON.stringify([{ member_id: m(anaId), amount_cents: 2100 }])}', '${JSON.stringify([half(anaId), half(brunoId)])}')`,
  );
  as(brunoId, `select public.decidir_gasto('${e}', true)`);
  const enter = async (email) => {
    const p = await person(b, email);
    await p.goto(BASE + '/acceso');
    await p.getByLabel('Correo').first().fill(email);
    await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
    await button(p, 'Iniciar sesión').click();
    await p.waitForURL((u) => !u.pathname.includes('acceso'));
    return p;
  };
  const expense = `${BASE}/grupos/${g}/gasto/${e}`;

  console.log('\n== Cerrado');
  q('select private.abrir_denuncias(false)');
  let p = await enter(bruno);
  await p.goto(expense);
  await seen(shown(p, 'Un insulto feo'));
  await p.waitForTimeout(1200);
  check((await p.getByText('Denunciar este gasto').count()) === 0, 'no se ofrece denunciar');
  await p.goto(BASE + '/denunciar');
  check(await seen(shown(p, /todavía no está abierto/)), 'y quien abre la dirección lo sabe');

  console.log('\n== Abierto: Bruno denuncia un gasto');
  q("select private.abrir_denuncias(true, 'pruebas@correo-real.es')");
  const traces = () =>
    q(
      `select (select count(*) from audit_log where group_id = '${g}'), (select count(*) from expense_messages where group_id = '${g}'), (select count(*) from ledger_chain where group_id = '${g}'), (select count(*) from private.outbox)`,
    );
  await p.goto(expense);
  await button(p, 'Denunciar este gasto').click();
  check(await seen(shown(p, /no se avisa a nadie/)), 'se le dice que el grupo no se entera');
  check(
    (await p.getByText('Un insulto feo').filter({ visible: true }).count()) === 0,
    'la pantalla no repite lo denunciado',
  );
  await button(p, 'Enviar').click();
  check(await seen(shown(p, 'Elige qué pasa.')), 'sin motivo no se envía');
  await p.getByRole('radio', { name: /^Amenazas/ }).click();
  check(await seen(button(p, 'Llamar al 112')), 'con amenazas, lo primero es el 112');
  await p.getByRole('radio', { name: /^Insultos/ }).click();
  await look(p, 'gasto');
  const before = traces();
  await button(p, 'Enviar').click();
  check(await seen(shown(p, 'Recibido')), 'recibida');
  const ref = (await shown(p, /^[0-9A-F]{5}-[0-9A-F]{5}$/).innerText()).trim();
  await look(p, 'recibida');
  check(traces() === before, 'en el grupo no queda rastro');
  check(q('select count(*) from private.reports') === '1', 'hay una denuncia, no dos');
  await p.goto(`${BASE}/grupos/${g}/miembro/${m(anaId)}`);
  check(await seen(button(p, 'Denunciar a esta persona')), 'también se puede denunciar a una persona');

  console.log('\n== Se responde');
  q(
    `select private.resolver_denuncia('${ref}', 'ocultar', 'Insulto en el concepto', 'Prueba', 'Hemos quitado el texto del gasto.')`,
  );
  await p.goto(expense);
  check(await seen(shown(p, 'Contenido retirado')), 'el texto ya no está');
  check((await p.getByText('Un insulto feo').count()) === 0, 'en ningún sitio de la pantalla');
  check(await seen(shown(p, /21,00/)), 'el importe sigue');
  await look(p, 'retirado');

  console.log('\n== Sin cuenta');
  const visitor = await person(b, 'visita');
  await visitor.goto(BASE + '/sin-cuenta');
  check(await seen(shown(visitor, 'Alguien lleva cuentas contigo')), 'la página del aviso se abre sin cuenta');
  await look(visitor, 'sin-cuenta');
  await button(visitor, 'Pedir que quitéis mis datos').click();
  check(
    (await visitor.getByRole('radio', { name: /^Quiero que quitéis/ }).getAttribute('aria-checked')) === 'true',
    'el motivo ya viene elegido',
  );
  await button(visitor, 'Enviar').click();
  check(await seen(shown(visitor, /^Di dónde está/)), 'pide saber dónde está');
  await visitor.getByLabel('Dónde está').fill('Grupo Piso, me llaman Marta');
  await visitor.getByLabel('Qué ha pasado').fill('No quiero aparecer con mi nombre');
  await visitor.getByLabel('Tu correo (opcional)').fill('esto no es un correo');
  await button(visitor, 'Enviar').click();
  check(await seen(shown(visitor, 'Ese correo no parece válido')), 'avisa de un correo mal escrito');
  await visitor.getByLabel('Tu correo (opcional)').fill('');
  await look(visitor, 'publica');
  await button(visitor, 'Enviar').click();
  check(await seen(shown(visitor, 'Recibido')), 'y se envía sin cuenta');
  await visitor.goto(BASE + '/ayuda');
  await visitor.getByText('Un contenido, una persona, o que quitemos tus datos').click();
  await visitor.getByLabel('Referencia').fill(ref.toLowerCase().replace('-', ' '));
  await button(visitor, 'Ver la respuesta').click();
  check(await seen(shown(visitor, 'Hemos quitado el texto del gasto.')), 'la respuesta se lee con la referencia');
  await shown(visitor, 'Hemos quitado el texto del gasto.').scrollIntoViewIfNeeded();
  await look(visitor, 'respuesta');

  console.log('\n== Ana apunta a alguien sin cuenta');
  const a = await enter(ana);
  await a.goto(`${BASE}/grupos/${g}/mas`);
  await a.getByText('Añadir sin cuenta').filter({ visible: true }).last().click();
  await a.getByLabel('Añadir sin cuenta').last().fill('Marta');
  await button(a, 'Añadir').click();
  check(await seen(shown(a, '¿Lo sabe Marta?')), 'se le dice que hay que contárselo');
  check(await seen(shown(a, /^Hola, Marta\..*\/sin-cuenta$/)), 'con el mensaje escrito y el enlace');
  await look(a, 'aviso');
  await button(a, 'No es seguro').click();
  check(await seen(shown(a, 'Tu seguridad')), 'si no es seguro, lleva a la ayuda');
  await a.goBack();
  await a.waitForTimeout(1200);
  check((await a.getByText('¿Lo sabe Marta?').filter({ visible: true }).count()) === 0, 'y no se insiste');
  const kept = await a.evaluate(() => Object.entries(localStorage).filter(([k]) => k.includes('aviso.')));
  check(kept.length === 1 && kept[0][1] === '1', 'en el dispositivo no queda qué se contestó');

  console.log('\n== Cuenta bloqueada');
  q(`select private.resolver_denuncia('${ref}', 'bloquear', 'Reincide en los insultos', 'Prueba')`);
  await a.goto(`${BASE}/grupos/${g}`);
  check(await seen(shown(a, 'Contenido retirado')), 've sus cuentas');
  await a.goto(`${BASE}/grupos/${g}/mas`);
  await a.getByText('Añadir sin cuenta').filter({ visible: true }).last().click();
  await a.getByLabel('Añadir sin cuenta').last().fill('Otra');
  await button(a, 'Añadir').click();
  check(await seen(shown(a, /^Tu cuenta está bloqueada/)), 'pero no cambia nada, y se le dice');
  check(
    q(`select count(*) from group_members where group_id = '${g}' and display_name = 'Otra'`) === '0',
    'en la base tampoco',
  );

  q('select private.abrir_denuncias(false)');
  const errors = [...p.errors, ...visitor.errors].filter((x) => !/Failed to load resource/.test(x));
  check(!errors.length, `sin errores en consola ${errors.join(' | ')}`);
  await b.close();
  console.log(fails.length ? `\n${fails.length} fallos` : '\nDenuncias: todo bien');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  q('select private.abrir_denuncias(false)');
  console.error(e);
  process.exit(1);
});

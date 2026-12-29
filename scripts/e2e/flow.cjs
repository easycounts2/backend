// Recorrido completo con dos personas: registro, grupo, invitación, gasto, aceptación y liquidación.
// Falla (exit 1) si alguna comprobación no se cumple. Se lanza con scripts/e2e/run.sh.
const { adult, chromium, BASE, person, shot, text } = require('./lib.cjs');
const { execSync } = require('child_process');
const fails = [];
function check(ok, what) {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
}
const q = (sql) => execSync(`PGPASSWORD=postgres psql -h localhost -U postgres rest -Atc "${sql}"`).toString().trim();
async function register(p, name, email) {
  await p.goto(BASE + '/registro');
  await p.waitForTimeout(1500);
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
  await shot(p, 'registro');
  await p.getByRole('button', { name: 'Crear cuenta' }).click();
  await p.waitForTimeout(2500);
}
(async () => {
  const b = await chromium.launch();
  const ana = await person(b, 'ana');
  try {
    await register(ana, 'Ana', 'ana@prueba.es');
    await shot(ana, 'primer-grupo');
    await ana.getByText('Piso compartido', { exact: true }).last().click();
    await ana.getByRole('button', { name: 'Continuar' }).click();
    await ana
      .getByLabel(/Nombre del grupo/)
      .last()
      .fill('Piso Lavapiés');
    await ana.getByRole('button', { name: 'Crear grupo' }).click();
    await ana.getByRole('button', { name: 'Invitar ahora' }).click();
    await ana.waitForTimeout(3000);
    console.log('TRAS-CREAR', ana.url());
    if (!ana.url().includes('/invitar')) {
      await ana.goto(ana.url().replace(/\/$/, '') + '/invitar');
      await ana.waitForTimeout(2500);
    }
    ana.groupUrl = ana.url().replace('/invitar', '');
    await shot(ana, 'invitar');
    await ana.getByRole('button', { name: 'Crear enlace' }).click();
    await ana.waitForTimeout(2000);
    const html = await ana.content();
    // El enlace se enseña sin «https://» y en una línea; en el texto sigue entero.
    const token = html.match(/\/unirse\/([\w-]+)/)[1];
    const bruno = await person(b, 'bruno');
    global.bruno = bruno;
    await bruno.goto(BASE + '/unirse/' + token);
    await bruno.waitForTimeout(2500);
    await shot(bruno, 'unirse');
    // Aquí Bruno entra con cuenta: tiene que apuntar gastos. Sin cuenta, en segunda-persona.cjs.
    await bruno.getByRole('button', { name: 'Ya tengo cuenta' }).click();
    await bruno.waitForTimeout(1000);
    await bruno.getByText('¿No tienes cuenta? Créala').click();
    await bruno.waitForTimeout(1000);
    await bruno.locator('input[aria-label="Nombre"]').last().fill('Bruno');
    await bruno.locator('input[aria-label*="orreo"]').last().fill('bruno@prueba.es');
    await bruno.locator('input[aria-label^="Contraseña"]').last().fill('Contrasena-segura-1');
    await adult(bruno).click();
    await bruno.getByRole('button', { name: 'Crear cuenta' }).click();
    await bruno.waitForTimeout(3000);
    await shot(bruno, 'invitacion-con-cuenta');
    await bruno.getByText('Unirme al grupo', { exact: true }).click();
    await bruno.waitForTimeout(3000);
    await ana.goto(ana.groupUrl);
    await ana.waitForTimeout(3000);
    await shot(ana, 'grupo-con-bruno');
    await bruno.getByRole('button', { name: 'Añadir gasto', exact: true }).last().click();
    await bruno.waitForTimeout(2000);
    await shot(bruno, 'form-gasto');
    await bruno.locator('input[aria-label="Importe"]').last().fill('90');
    await bruno.locator('input[aria-label="Concepto"]').last().fill('Compra del mes');
    await bruno
      .getByRole('radio', { name: 'Tú' })
      .last()
      .click()
      .catch(() => {});
    await shot(bruno, 'gasto-relleno');
    await bruno.getByRole('button', { name: 'Guardar gasto' }).last().click();
    await bruno.waitForTimeout(3000);
    await shot(bruno, 'gasto-guardado-pendiente');
    check(
      (await text(bruno)).includes('Este mes aún no cuenta ningún gasto'),
      'el gasto de 90 € no cuenta en el saldo hasta que Ana lo acepte',
    );
    await ana.goto(BASE + '/actividad');
    await ana.waitForTimeout(3000);
    await shot(ana, 'actividad');
    await ana.getByText('Compra del mes').first().click();
    await ana.waitForTimeout(2500);
    await shot(ana, 'detalle-gasto');
    await ana.getByRole('button', { name: 'Aceptar', exact: true }).last().click();
    await ana.waitForTimeout(3000);
    await ana.goto(ana.groupUrl);
    await ana.waitForTimeout(3500);
    await shot(ana, 'grupo-debe-45');
    check(
      /Si cerraseis hoy, le pasarías 45,00.€ a Bruno/.test(await text(ana)),
      'tras aceptar, Ana debe 45,00 € a Bruno',
    );
    await ana.goto(ana.groupUrl + '/liquidar');
    await ana.waitForTimeout(3000);
    await ana.locator('input[aria-label="Importe"]').last().fill('26,75');
    await ana.getByText('Bizum', { exact: true }).last().click();
    await shot(ana, 'liquidar-2675');
    await ana.getByRole('button', { name: 'Revisar' }).last().click();
    await ana.waitForTimeout(1500);
    await shot(ana, 'revisar-pago');
    const btn = ana.getByRole('button', { name: 'Sí, registrar' }).last();
    await Promise.all([btn.click(), btn.click({ force: true }).catch(() => {})]);
    await ana.waitForTimeout(3000);
    await bruno.goto(BASE + '/actividad');
    await bruno.waitForTimeout(3000);
    await shot(bruno, 'actividad-pago');
    check(q('select count(*) from settlements') === '1', 'doble toque en «Sí, registrar» deja un solo pago');
    check(q('select amount_cents from settlements') === '2675', 'el pago guardado es de 26,75 € exactos');
    check(
      /Cobro por confirmar/.test(await text(bruno)) && /Pago de Ana/.test(await text(bruno)),
      'Bruno ve en Actividad el cobro que tiene que confirmar',
    );
    await bruno.goto(ana.groupUrl);
    await bruno.waitForTimeout(3000);
    await bruno.goto(ana.groupUrl + '/saldos');
    await bruno.waitForTimeout(3000);
    await shot(bruno, 'saldos');
    check(/Ana te paga \| 18,25.€/.test(await text(bruno)), 'Saldos: queda que Ana pague 18,25 € a Bruno');
    await bruno.getByText('Lo he recibido', { exact: true }).last().click();
    await bruno.waitForTimeout(2500);
    // Ana paga lo que queda
    await ana.goto(ana.groupUrl + '/liquidar');
    await ana.waitForTimeout(3000);
    check(
      (await ana.locator('input[aria-label="Importe"]').last().inputValue()) === '18,25',
      'lo que queda por pagar se propone al céntimo: 18,25 €',
    );
    await ana.getByText('Bizum', { exact: true }).last().click();
    await ana.getByRole('button', { name: 'Revisar' }).last().click();
    await ana.waitForTimeout(1200);
    await ana.getByRole('button', { name: 'Sí, registrar' }).last().click();
    await ana.waitForTimeout(2500);
    await bruno.goto(ana.groupUrl + '/saldos');
    await bruno.waitForTimeout(3000);
    await bruno.getByText('Lo he recibido', { exact: true }).last().click();
    await bruno.waitForTimeout(2500);
    await bruno.goto(ana.groupUrl);
    await bruno.waitForTimeout(3000);
    await ana.goto(ana.groupUrl);
    await ana.waitForTimeout(3000);
    await shot(ana, 'al-dia');
    check(
      (await text(ana)).includes('Nadie debe nada') && (await text(bruno)).includes('Nadie debe nada'),
      'al final los dos ven «Nadie debe nada»',
    );
    // Grupo sensible: el enlace no basta, Ana decide quién entra.
    await ana.goto(BASE + '/grupos/nuevo');
    await ana.waitForTimeout(2000);
    await ana.getByRole('radio', { name: 'Coparentalidad' }).click();
    await ana.getByLabel('Nombre del grupo').last().fill('Los peques');
    await ana.getByRole('button', { name: 'Crear grupo' }).last().click();
    await ana.waitForTimeout(3000);
    const peques = q("select id from groups where name = 'Los peques'");
    await ana.goto(`${BASE}/grupos/${peques}/invitar`);
    await ana.waitForTimeout(2500);
    await ana.getByRole('button', { name: 'Crear enlace' }).click();
    await ana.waitForTimeout(2000);
    await shot(ana, 'enlace-con-aprobacion');
    const link = (await ana.content()).match(/\/unirse\/([\w-]+)/)[1];
    await bruno.goto(BASE + '/unirse/' + link);
    await bruno.waitForTimeout(2500);
    await bruno.getByRole('button', { name: 'Pedir entrar' }).click();
    await bruno.waitForTimeout(1500);
    await shot(bruno, 'peticion-enviada');
    const inside = () => q(`select count(*) from group_members where group_id = '${peques}' and left_at is null`);
    check(inside() === '1', 'con el enlace de coparentalidad, Bruno no entra hasta que Ana lo apruebe');
    await ana.goto(`${BASE}/grupos/${peques}`);
    await ana.waitForTimeout(3000);
    await shot(ana, 'quieren-entrar');
    await ana.getByRole('button', { name: 'Dejar entrar' }).click();
    await ana.waitForTimeout(2000);
    check(inside() === '2', 'Ana lo aprueba y Bruno ya está dentro');
    // No toca nada: su pantalla pregunta sola y abre el grupo.
    await bruno.waitForURL(new RegExp(`/grupos/${peques}`), { timeout: 15000 });
    await bruno.waitForTimeout(2000);
    await shot(bruno, 'dentro-de-los-peques');
    check((await text(bruno)).includes('Los peques'), 'Bruno ve el grupo tras la aprobación');
  } catch (e) {
    fails.push('paso interrumpido: ' + e.message.split('\n')[0]);
    console.log('FALLO', e.message.split('\n')[0]);
    await shot(ana, 'fallo');
    console.log(await text(ana));
  }
  check(ana.errors.length === 0, 'sin errores en la consola de Ana');
  if (global.bruno) check(global.bruno.errors.length === 0, 'sin errores en la consola de Bruno');
  console.log(fails.length ? `\n${fails.length} FALLAN` : '\nTODO OK');
  process.exitCode = fails.length ? 1 : 0;
  console.log('errores ana:', ana.errors.slice(0, 5));
  if (global.bruno) console.log('errores bruno:', global.bruno.errors.slice(0, 5));
  await b.close();
})();

// Sin proveedor de banco, la app no lo promete y «Movimientos» va con datos de ejemplo que no llegan a ningún grupo
// (src/features/bank/available.ts). Usa la cuenta de Ana que deja flow.cjs.
const { execSync } = require('child_process');
const { chromium, devices, BASE, menu, audit, shot, text } = require('./lib.cjs');
const q = (sql) => execSync(`PGPASSWORD=postgres psql -h localhost -U postgres rest -Atc "${sql}"`).toString().trim();
const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};

(async () => {
  const b = await chromium.launch();
  const ana = "(select id from auth.users where email = 'ana@prueba.es')";
  q(`insert into public.bank_waitlist (user_id) values (${ana}) on conflict do nothing`);
  for (const [name, profile] of [
    ['movil', { ...devices['iPhone 13'] }],
    ['escritorio', { viewport: { width: 1280, height: 820 } }],
  ]) {
    const ctx = await b.newContext({ ...profile, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    const p = await ctx.newPage();
    const errors = [];
    p.label = name;
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + '/acceso');
    await p.getByLabel('Correo').first().fill('ana@prueba.es');
    await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
    await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
    const tabs = menu(p);
    await tabs.first().waitFor();
    const names = (await tabs.allInnerTexts()).map((x) => x.trim().split('\n').pop());
    check(names.join() === 'Grupos,Calendario,Actividad,Yo', `${name}: cuatro pestañas (${names.join(', ')})`);
    await p.waitForTimeout(1500);
    await shot(p, `sin-banco-${name}-inicio`);
    const issues = await audit(p);
    check(!issues.length, `${name}: accesibilidad AA sin incidencias ${JSON.stringify(issues)}`);
    // Movimientos: abre ya con datos inventados, dice que lo son y nada de lo que se prueba llega al servidor.
    const gastos = () => q('select count(*) from public.expenses');
    const antes = gastos();
    const escrituras = [];
    p.on('request', (r) => {
      if (/\/rpc\/(guardar|borrar)_gasto/.test(r.url())) escrituras.push(r.url());
    });
    const limpia = async (donde) => {
      await p.waitForTimeout(600);
      await shot(p, `movimientos-${name}-${donde}`);
      const v = await audit(p);
      check(!v.length, `${name}: ${donde}, accesibilidad AA sin incidencias ${JSON.stringify(v)}`);
    };
    await tabs.nth(2).click();
    await p.waitForURL(/\/actividad$/);
    check(!(await p.getByRole('button', { name: /^Movimientos/ }).count()), `${name}: Actividad ya no lleva la puerta`);
    await p.getByRole('button', { name: 'Añadir gasto', exact: true }).last().click();
    await p.waitForURL(/\/gasto\/nuevo/);
    const puerta = p.getByRole('button', { name: 'Movimientos. Con datos de ejemplo' });
    await puerta.waitFor();
    await limpia('puerta');
    const caja = await puerta.boundingBox();
    const alto = p.viewportSize().height;
    check(caja.height <= 48 && caja.y > alto * 0.7, `${name}: botón fino (${caja.height} px) y abajo`);
    await puerta.dblclick();
    await p.waitForURL(/\/movimientos(\?|$)/);
    await p.getByText(/^MODO DEMO/).waitFor();
    await p.getByRole('button', { name: 'Atrás', exact: true }).last().click();
    await p.waitForURL(/\/gasto\/nuevo/);
    check(await puerta.isVisible(), `${name}: un doble toque abre una vez y «Volver» deja en el gasto`);
    const guardar = p.getByRole('button', { name: 'Guardar gasto' });
    const importe = p.getByLabel('Importe', { exact: true }).last();
    check(!(await guardar.count()), `${name}: en blanco, abajo solo está Movimientos`);
    await importe.fill('12,50');
    await guardar.waitFor();
    check(!(await puerta.count()), `${name}: al escribir, abajo se guarda`);
    await limpia('escribiendo');
    await importe.fill('');
    await puerta.waitFor();
    await puerta.focus();
    await p.keyboard.press('Enter');
    await p.getByText(/^MODO DEMO/).waitFor();
    const cargos = p.getByRole('button', { name: /^Compartir\. / });
    check(
      (await cargos.count()) > 10,
      `${name}: la bandeja abre con datos de ejemplo (${await cargos.count()} cargos)`,
    );
    await limpia('bandeja');
    await cargos.first().click();
    await p.getByText('Con qué grupo').waitFor();
    const grupos = q("select string_agg(name, '|') from public.groups").split('|');
    const vista = await text(p);
    check(/Piso de ejemplo/.test(vista) && !grupos.some((g) => vista.includes(g)), `${name}: solo grupos de ejemplo`);
    await p.getByText('Piso de ejemplo').last().click();
    await limpia('compartir');
    await p.getByRole('button', { name: 'Compartir con el grupo' }).click();
    await p.getByText('Es una prueba:', { exact: false }).waitFor();
    check(
      !(await p.getByRole('button', { name: 'Ver el gasto' }).count()),
      `${name}: sin botón a un gasto que no existe`,
    );
    await limpia('compartido');
    await p.getByRole('button', { name: /^Deshacer/ }).click();
    await p.getByText('Deshecho.', { exact: false }).waitFor();
    check(gastos() === antes && !escrituras.length, `${name}: ningún gasto nuevo en la base ni petición al servidor`);
    await p.goto(BASE + '/movimientos');
    await p.getByRole('button', { name: /^Quitar los datos de ejemplo/ }).click();
    await p.getByRole('button', { name: 'Sí, quitar' }).click();
    await p.getByText('Datos de ejemplo quitados.').waitFor();
    await p.reload();
    await p.getByRole('button', { name: 'Probar con datos de ejemplo' }).waitFor();
    await limpia('sin-datos');
    check(!(await p.getByText(/^MODO DEMO/).count()), `${name}: quitados, siguen quitados al volver a abrir`);
    await p.getByRole('button', { name: 'Probar con datos de ejemplo' }).click();
    await p.getByRole('checkbox').first().click();
    await p.getByRole('button', { name: 'Dar acceso de solo lectura' }).click();
    await cargos.first().waitFor();
    check(true, `${name}: se pueden volver a poner`);
    await p.goto(BASE + '/empezar');
    await p.getByText('Pregunta 1 de 2').waitFor();
    await p.getByRole('button', { name: /^Piso/ }).click();
    await p.getByRole('button', { name: /^A partes iguales/ }).click();
    await p.waitForURL(/grupos\/nuevo/);
    check(!/banco/i.test(await text(p)), `${name}: dos preguntas y directo a «Nuevo grupo», sin banco`);
    await p.goto(BASE + '/ajustes');
    const leave = p.getByRole('button', { name: 'Salir de la lista' });
    if (name === 'movil') {
      await leave.waitFor();
      await leave.scrollIntoViewIfNeeded();
      await shot(p, 'sin-banco-movil-perfil');
      await leave.click();
      await leave.waitFor({ state: 'detached' });
      check(
        q(`select count(*) from public.bank_waitlist where user_id = ${ana}`) === '0',
        'desde Ajustes se sale de la lista',
      );
    } else {
      await p.waitForTimeout(2500);
      check(
        !(await leave.count()) && !/llegue mi banco/.test(await text(p)),
        'a quien no está en la lista no se le ofrece',
      );
    }
    check(!errors.length, `${name}: sin errores de página ${errors.join('; ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLOS` : '\nTODO OK');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  console.error('FALLA', e);
  process.exit(1);
});

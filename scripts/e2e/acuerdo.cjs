// Contar sin preguntar pide el sí de todos: lo propone Ana, a Bruno se le explica, y hasta que acepta se pregunta.
const { execSync } = require('child_process');
const { adult, audit, BASE, chromium, person, SCREENS } = require('./lib.cjs');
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
const seen = (l) =>
  l.waitFor({ timeout: 15000 }).then(
    () => true,
    () => false,
  );
async function look(p, name) {
  await p.waitForTimeout(700);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/acuerdo-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}

(async () => {
  const b = await chromium.launch();
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [anaId, brunoId] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const as = (id, sql) => q(`set request.jwt.claim.sub = '${id}'; ${sql}`).split('\n').pop();
  const g = as(anaId, "select public.crear_grupo('Los peques', 'coparentalidad')");
  q(`insert into group_members (group_id, user_id, display_name) values ('${g}', '${brunoId}', 'Bruno')`);
  const m = (u) => q(`select id from group_members where group_id = '${g}' and user_id = '${u}'`);
  const spend = () => {
    const half = (u) => ({ member_id: m(u), amount_cents: 1000 });
    const e = as(
      anaId,
      `select public.guardar_gasto('${g}', 'Libros', 2000, '${JSON.stringify([{ member_id: m(anaId), amount_cents: 2000 }])}', '${JSON.stringify([half(anaId), half(brunoId)])}')`,
    );
    return q(`select status from expenses where id = '${e}'`);
  };
  const enter = async (email) => {
    const p = await person(b, email);
    await p.goto(BASE + '/acceso');
    await p.getByLabel('Correo').first().fill(email);
    await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
    await button(p, 'Iniciar sesión').click();
    await p.waitForURL((u) => !u.pathname.includes('acceso'));
    return p;
  };

  console.log('\n== Ana lo propone');
  const ana = await enter('ana@prueba.es');
  await ana.goto(`${BASE}/grupos/${g}/ajustes`);
  await ana.getByRole('switch', { name: 'Aceptar gastos automáticamente' }).click();
  await button(ana, 'Guardar').click();
  check(await seen(ana.getByText(/^Propuesto\. Empezará cuando/)), 'se le dice que es una propuesta');
  check(await seen(ana.getByText('En espera. Falta por aceptar: Bruno.')), 'y quién falta');
  await look(ana, 'ajustes');
  check(spend() === 'pending', 'mientras tanto, un gasto se pregunta');
  await ana.goto(`${BASE}/grupos/${g}/gasto/nuevo`);
  check(await seen(ana.getByText(/las demás personas tendrán que aceptarlo/)), 'y al apuntarlo no promete otra cosa');

  console.log('\n== Bruno decide');
  const bruno = await enter('bruno@prueba.es');
  await bruno.goto(`${BASE}/grupos/${g}`);
  check(await seen(button(bruno, 'Ver qué cambia')), 'lo ve al abrir el grupo');
  await look(bruno, 'grupo');
  await button(bruno, 'Ver qué cambia').click();
  check(await seen(button(bruno, 'Acepto que cuenten sin preguntar')), 'puede aceptarlo');
  await look(bruno, 'pendiente');
  await button(bruno, 'Prefiero que se pregunte').click();
  await bruno.waitForURL((u) => u.pathname.endsWith(g));
  await bruno.reload();
  await seen(bruno.getByText('Los peques').last());
  await bruno.waitForTimeout(1500);
  check((await button(bruno, 'Ver qué cambia').count()) === 0, 'si prefiere que no, no se le insiste');
  check(spend() === 'pending', 'y se sigue preguntando');

  await bruno.goto(`${BASE}/grupos/${g}/acuerdo`);
  await seen(button(bruno, 'Acepto que cuenten sin preguntar'));
  // Ana cambia las reglas mientras Bruno mira: no se acepta lo que no ha visto.
  as(anaId, `select public.guardar_regla('${g}', 'preapproved', 'ropa')`);
  await button(bruno, 'Acepto que cuenten sin preguntar').click();
  check(await seen(bruno.getByText(/Las reglas han cambiado mientras las mirabas/)), 'si cambian, se le avisa');
  check(await seen(bruno.getByText('Ropa, cualquier importe')), 'y ve las nuevas');
  check(spend() === 'pending', 'sin dar nada por aceptado');
  await button(bruno, 'Acepto que cuenten sin preguntar').click();
  check(await seen(bruno.getByText('Aceptado por todos')), 'con su sí, empieza');
  await look(bruno, 'en-marcha');
  check(spend() === 'accepted', 'y el gasto cuenta al apuntarlo');
  await button(bruno, 'Retirar mi acuerdo').click();
  check(await seen(bruno.getByText(/^Retirado\./)), 'lo retira cuando quiere, sin administrar el grupo');
  check(spend() === 'pending', 'y se vuelve a preguntar');

  console.log('\n== Marta entró sin cuenta');
  const piso = as(anaId, "select public.crear_grupo('Piso de prueba', 'piso')");
  await ana.goto(`${BASE}/grupos/${piso}/invitar`);
  await button(ana, 'Crear enlace').click();
  await ana.getByRole('img', { name: /Código QR/ }).waitFor();
  const token = (await ana.content()).match(/\/unirse\/([\w-]+)/)[1];
  as(anaId, `update public.groups set auto_accept = true where id = '${piso}'`);
  const marta = await person(b, 'marta');
  await marta.goto(`${BASE}/unirse/${token}`);
  await marta.getByLabel('Tu nombre').fill('Marta');
  await adult(marta).click();
  await button(marta, 'Unirme al grupo').click();
  await marta.waitForURL(new RegExp(`/grupos/${piso}`));
  await button(marta, 'Ver qué cambia').click();
  check(await seen(marta.getByText(/hace falta una cuenta/)), 'se le dice por qué no puede aceptarlo');
  check(
    (await button(marta, 'Acepto que cuenten sin preguntar').count()) === 0,
    'sin un botón que el servidor le rechazaría',
  );
  await look(marta, 'invitada');
  await button(marta, 'Crear mi cuenta').click();
  check(
    await marta.waitForURL(/crear-cuenta/).then(
      () => true,
      () => false,
    ),
    'y puede crearla desde ahí',
  );

  console.log('\n== Ninguna pantalla pide datos sin parar');
  const busy = await Promise.all(
    SCREENS.map(async ([name, path]) => {
      const p = await ana.context().newPage();
      await p.goto(`${BASE}/grupos/${g}${path}`);
      await p.waitForTimeout(6000);
      let n = 0;
      p.on('request', (q) => (n += /\/rest\/v1\//.test(q.url()) ? 1 : 0));
      await p.waitForTimeout(3000);
      await p.close();
      return n > 3 ? `${name}: ${n} en 3 s` : null;
    }),
  );
  check(!busy.some(Boolean), `las ${SCREENS.length} del grupo se quedan quietas ${busy.filter(Boolean).join(', ')}`);

  const errors = [...ana.errors, ...bruno.errors, ...marta.errors].filter((e) => !/status of 400/.test(e));
  check(!errors.length, `sin errores en consola ${errors.join(' / ')}`);
  await b.close();
  if (fails.length) {
    console.log('\nFALLAN ' + fails.length);
    process.exit(1);
  }
  console.log('\nAcuerdo de todos: todo bien');
})();

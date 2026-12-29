// Recibos: quien lo subió lo borra aunque esté aceptado, los demás lo ven escrito, y la descarga de datos se los lleva.
const { execFileSync, execSync } = require('child_process');
const fs = require('fs');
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
const seen = (l) =>
  l.waitFor({ timeout: 15000 }).then(
    () => true,
    () => false,
  );
async function look(p, name) {
  await p.waitForTimeout(700);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/recibos-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}

(async () => {
  const b = await chromium.launch();
  // Carla es de usar y tirar: al final borra su cuenta.
  const email = `carla${Date.now()}@prueba.es`;
  await fetch('http://localhost:9000/auth/v1/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password: 'Contrasena-segura-1',
      data: { display_name: 'Carla', terms_accepted: true, adult_confirmed: true, consent_version: 'prueba' },
    }),
  });
  const uid = (x) => q(`select id from auth.users where email = '${x}'`);
  const [carlaId, brunoId] = [uid(email), uid('bruno@prueba.es')];
  const as = (id, sql) => q(`set request.jwt.claim.sub = '${id}'; ${sql}`).split('\n').pop();
  const g = as(carlaId, "select public.crear_grupo('Con recibos', 'coparentalidad')");
  q(`insert into group_members (group_id, user_id, display_name) values ('${g}', '${brunoId}', 'Bruno')`);
  const m = (u) => q(`select id from group_members where group_id = '${g}' and user_id = '${u}'`);
  const half = (u) => ({ member_id: m(u), amount_cents: 2500 });
  const e = as(
    carlaId,
    `select public.guardar_gasto('${g}', 'Dentista', 5000, '${JSON.stringify([{ member_id: m(carlaId), amount_cents: 5000 }])}', '${JSON.stringify([half(carlaId), half(brunoId)])}')`,
  );
  const put = (n) => {
    const path = `${g}/${e}/${n}`;
    q(`insert into storage.objects (bucket_id, name, owner) values ('receipts', '${path}', '${carlaId}')`);
    as(carlaId, `select public.adjuntar_recibo('${e}', '${path}')`);
    return path;
  };
  const files = () =>
    q(`select string_agg(split_part(name, '/', 3), ',' order by name) from storage.objects where owner = '${carlaId}'`);
  put('uno.jpg');
  as(brunoId, `select public.decidir_gasto('${e}', true)`);
  put('dos.jpg');
  const enter = async (mail) => {
    const p = await person(b, mail);
    await p.goto(BASE + '/acceso');
    await p.getByLabel('Email').first().fill(mail);
    await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
    await button(p, 'Iniciar sesión').click();
    await p.waitForURL((u) => !u.pathname.includes('acceso'));
    return p;
  };
  const row = (p, name) => p.getByText(name).filter({ visible: true }).last();

  console.log('\n== Bruno no puede con el de Carla');
  const bruno = await enter('bruno@prueba.es');
  await bruno.goto(`${BASE}/grupos/${g}/gasto/${e}`);
  await seen(row(bruno, 'Ver recibo'));
  await bruno.waitForTimeout(800);
  check(!(await bruno.getByText(/Borrar (el )?recibo/).count()), 'a Bruno no se le ofrece borrarlo');

  console.log('\n== Carla borra un recibo aceptado');
  const carla = await enter(email);
  await carla.goto(`${BASE}/grupos/${g}/gasto/${e}`);
  check(await seen(row(carla, 'Borrar recibo')), 'puede borrar el que se ve');
  check(await seen(row(carla, /^Borrar el recibo anterior, del/)), 'y el que cambió');
  await row(carla, /^Borrar el recibo anterior, del/).click();
  await row(carla, 'Pulsa otra vez para borrarlo').click();
  await seen(row(carla, 'Recibo borrado. El gasto sigue como estaba.'));
  check(files() === 'dos.jpg', 'el anterior desaparece del almacén y el actual no');
  await row(carla, 'Borrar recibo').click();
  check(await seen(row(carla, /El historial dirá que lo has borrado/)), 'antes de borrarlo se le avisa de lo que pasa');
  check(files() === 'dos.jpg', 'el primer toque no borra nada');
  await row(carla, 'Pulsa otra vez para borrarlo').scrollIntoViewIfNeeded();
  await look(carla, 'aviso');
  await row(carla, 'Pulsa otra vez para borrarlo').click();
  await carla.waitForTimeout(1500);
  check(files() === '', 'el segundo borra el archivo');
  check(
    q(`select status || ' ' || group_amount_cents from expenses where id = '${e}'`) === 'accepted 5000',
    'el gasto sigue aceptado',
  );
  await bruno.reload();
  check(await seen(row(bruno, 'Ha borrado el recibo que subió.')), 'Bruno ve que lo ha borrado');
  check(!(await bruno.getByText('Ver recibo').filter({ visible: true }).count()), 'y ya no se ofrece abrirlo');
  await row(bruno, 'Ha borrado el recibo que subió.').scrollIntoViewIfNeeded();
  await look(bruno, 'historial');

  console.log('\n== Descargar mis datos');
  put('tres.jpg');
  const old = as(carlaId, "select public.crear_grupo('Viaje viejo', 'viaje')");
  q(`update group_members set left_at = now() where group_id = '${old}'`);
  await carla.goto(BASE + '/ajustes');
  const [file] = await Promise.all([carla.waitForEvent('download'), row(carla, 'Descargar mis datos').click()]);
  check(/^easycounts-mis-datos-\d{4}-\d\d-\d\d\.zip$/.test(file.suggestedFilename()), 'baja un ZIP con la fecha');
  const zip = '/tmp/e2e/mis-datos.zip';
  await file.saveAs(zip);
  const read = (code) =>
    execFileSync('python3', ['-c', `import zipfile,json\nz=zipfile.ZipFile('${zip}')\n${code}`])
      .toString()
      .trim();
  check(read('print(z.testzip())') === 'None', 'se abre y no está dañado');
  check(
    read('print(",".join(sorted(z.namelist())))') === `LEEME.txt,mis-datos.json,recibos/${e}/tres.jpg`,
    'lleva el JSON y el recibo',
  );
  const data = JSON.parse(read("print(z.read('mis-datos.json').decode())"));
  check(
    data.my_receipts[0].file === `recibos/${e}/tres.jpg` && !data.files_not_included.length,
    'el JSON dice dónde está cada recibo',
  );
  check(data.groups_i_left.map((x) => x.group.name).join() === 'Viaje viejo', 'y llega al grupo que dejó');
  check(!JSON.stringify(data.groups_i_left).includes('Bruno'), 'sin nadie más dentro');

  console.log('\n== Borrar la cuenta con los recibos');
  await carla.goto(BASE + '/perfil/borrar-cuenta');
  const also = carla.getByRole('switch', { name: 'Borrar también mis recibos' });
  check(await seen(also), 'se pregunta por los recibos');
  check(!(await also.isChecked()), 'y no viene marcado');
  await also.click();
  await look(carla, 'cuenta');
  await button(carla, 'Borrar mi cuenta para siempre').click();
  await carla.waitForURL(/bienvenida/, { timeout: 15000 }).catch(() => null);
  check(
    q(`select count(*) from auth.users where id = '${carlaId}'`) === '0' && files() === '',
    'se van la cuenta y los recibos',
  );
  check(
    q(`select count(*) from expenses where id = '${e}' and receipt_path is null`) === '1',
    'el gasto se queda, sin recibo',
  );

  const errors = [...carla.errors, ...bruno.errors];
  check(!errors.length, `sin errores en consola ${errors.join(' / ')}`);
  await b.close();
  fs.rmSync(zip, { force: true });
  console.log(fails.length ? `\nFALLAN ${fails.length}` : '\nRecibos: todo bien');
  if (fails.length) process.exit(1);
})();

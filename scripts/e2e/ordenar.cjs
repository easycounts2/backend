// «Tus grupos» en el orden de cada persona: arrastrar por el asa, flechas, cambiar el nombre y volver al automático.
// Usa las cuentas de Ana y Bruno que deja flow.cjs.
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
const last = (out) => out.match(/[0-9a-f-]{36}/g).at(-1);
const visible = (l) => l.filter({ visible: true });
const button = (p, name) => visible(p.getByRole('button', { name, exact: true })).last();
const NAMES = ['Piso Orden', 'Viaje Orden', 'Pareja Orden'];

async function open(b, email, options = devices['iPhone 13']) {
  const ctx = await b.newContext({ ...options, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  ctx.setDefaultTimeout(12000);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await p.goto(BASE + '/acceso');
  await p.getByLabel('Email').first().fill(email);
  await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
  await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
  await p.waitForURL((u) => !u.pathname.includes('acceso'));
  await button(p, 'Editar').waitFor();
  return p;
}
async function look(p, name) {
  await p.waitForTimeout(900);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ordenar-${name}.png` });
  const v = await audit(p);
  check(!v.length, `${name}: accesibilidad AA sin incidencias ${v.length ? JSON.stringify(v) : ''}`);
}
/** Los grupos de esta prueba, de arriba abajo, tal como se ven. */
async function seen(p, names = NAMES) {
  await p.waitForTimeout(900);
  const at = [];
  for (const n of names) {
    const box = await visible(p.getByText(n, { exact: true }))
      .first()
      .boundingBox();
    at.push([n, box ? box.y : NaN]);
  }
  return at
    .sort((a, b) => a[1] - b[1])
    .map(([n]) => n.split(' ')[0])
    .join(' ');
}
const first = (p) => p.mouse.wheel(0, -5000);

(async () => {
  const uid = (email) => q(`select id from auth.users where email = '${email}'`);
  const [anaId, brunoId] = [uid('ana@prueba.es'), uid('bruno@prueba.es')];
  const id = {};
  for (const [name, kind] of [
    ['Piso Orden', 'piso'],
    ['Viaje Orden', 'viaje'],
    ['Pareja Orden', 'pareja'],
  ]) {
    id[name] = last(
      q(`set request.jwt.claim.sub = '${anaId}'; select public.crear_grupo('${name}', '${kind}', 'EUR', false)`),
    );
    q(
      `insert into group_members (group_id, user_id, display_name, role) values ('${id[name]}', '${brunoId}', 'Bruno', 'member')`,
    );
  }

  const b = await chromium.launch();
  const ana = await open(b, 'ana@prueba.es');
  const start = await seen(ana);
  await look(ana, 'lista');
  await button(ana, 'Editar').click();
  await ana.getByText('Edita tus grupos').waitFor();
  check((await seen(ana)) === start, 'al entrar a ordenar, los grupos están como en la lista');
  await look(ana, 'modo');

  // Flechas: el último de los tres sube un puesto.
  const [, , c] = start.split(' ');
  await button(ana, `Subir «${c} Orden»`).click();
  const up = await seen(ana);
  check(up.split(' ').indexOf(c) === 1, `la flecha sube un puesto (${start} → ${up})`);

  // Arrastrar: el primero de los tres baja hasta el sitio del tercero.
  const top = up.split(' ')[0];
  const grip = ana.getByTestId(`asa-${id[`${top} Orden`]}`);
  const target = ana.getByTestId(`asa-${id[`${up.split(' ')[2]} Orden`]}`);
  await grip.scrollIntoViewIfNeeded();
  const [g, d] = [await grip.boundingBox(), await target.boundingBox()];
  const x = g.x + g.width / 2;
  await ana.mouse.move(x, g.y + g.height / 2);
  await ana.mouse.down();
  await ana.mouse.move(x, (g.y + d.y) / 2 + g.height / 2, { steps: 8 });
  if (process.env.SHOTS) await ana.screenshot({ path: `${process.env.SHOTS}/ordenar-arrastrando.png` });
  await ana.mouse.move(x, d.y + d.height / 2, { steps: 8 });
  await ana.mouse.up();
  const dragged = await seen(ana);
  check(dragged.split(' ')[2] === top, `arrastrar por el asa lo deja donde se suelta (${up} → ${dragged})`);

  // Cambiar el nombre: vacío no vale, cancelar no cambia nada, guardar lo ven los dos.
  await button(ana, 'Cambiar el nombre de «Piso Orden»').click();
  const name = visible(ana.getByLabel('Nombre del grupo')).last();
  await name.fill('   ');
  await button(ana, 'Guardar nombre').click();
  await look(ana, 'nombre-vacio');
  check(q(`select name from groups where id = '${id['Piso Orden']}'`) === 'Piso Orden', 'un nombre vacío no se guarda');
  await button(ana, 'Cancelar').click();
  await button(ana, 'Cambiar el nombre de «Piso Orden»').click();
  await ana.route('**/rest/v1/groups**', (r) => (r.request().method() === 'PATCH' ? r.abort() : r.continue()));
  await visible(ana.getByLabel('Nombre del grupo')).last().fill('Casa Orden');
  await button(ana, 'Guardar nombre').click();
  await visible(ana.getByRole('alert')).first().waitFor();
  check(
    (await visible(ana.getByLabel('Nombre del grupo')).last().inputValue()) === 'Casa Orden',
    'si falla la red avisa y conserva lo escrito',
  );
  await ana.unroute('**/rest/v1/groups**');
  await button(ana, 'Guardar nombre').click();
  await visible(ana.getByText('Casa Orden', { exact: true }))
    .first()
    .waitFor();
  check(
    q(`select name from groups where id = '${id['Piso Orden']}'`) === 'Casa Orden',
    'el nombre nuevo queda guardado',
  );
  const renamed = NAMES.map((n) => n.replace('Piso', 'Casa'));
  const mine = await seen(ana, renamed);
  check(mine === dragged.replace('Piso', 'Casa'), 'cambiar el nombre no cambia el orden');

  await button(ana, 'Listo').click();
  await button(ana, 'Editar').waitFor();
  check((await seen(ana, renamed)) === mine, 'la lista queda en el orden elegido');
  await ana.reload();
  await button(ana, 'Editar').waitFor();
  check((await seen(ana, renamed)) === mine, 'y sigue igual al volver a abrir la app');
  await first(ana);
  await look(ana, 'lista-ordenada');

  // Bruno no administra: puede ordenar lo suyo, no cambiar nombres. Y el orden de Ana no le llega.
  const bruno = await open(b, 'bruno@prueba.es', { viewport: { width: 320, height: 640 }, colorScheme: 'dark' });
  check((await seen(bruno, renamed)) === start.replace('Piso', 'Casa'), 'el orden de Ana no cambia la lista de Bruno');
  await button(bruno, 'Editar').click();
  await bruno.getByText('Edita tus grupos').waitFor();
  check(
    (await bruno.getByRole('button', { name: /^Cambiar el nombre de «(Casa|Viaje|Pareja) Orden»/ }).count()) === 0,
    'quien no administra no ve cambiar el nombre',
  );
  await look(bruno, 'oscuro-320');

  await button(ana, 'Editar').click();
  await button(ana, 'Volver al orden automático').click();
  check(
    (await seen(ana, renamed)) === start.replace('Piso', 'Casa'),
    'volver al automático recupera el orden de antes',
  );

  const wide = await open(b, 'ana@prueba.es', { viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce' });
  await look(wide, 'escritorio-lista');
  await button(wide, 'Editar').click();
  await look(wide, 'escritorio-modo');

  // Eliminar, solo para quien lo elimina y con dos confirmaciones.
  const inside = (who, g) =>
    q(`select role from group_members where group_id = '${id[g]}' and user_id = '${who}' and left_at is null`);
  await button(bruno, 'Eliminar «Viaje Orden» de tus grupos').click();
  await look(bruno, 'eliminar-1');
  await button(bruno, 'Continuar').dblclick();
  await bruno.waitForTimeout(600);
  check(inside(brunoId, 'Viaje Orden') === 'member', 'un doble toque en «Continuar» no elimina');
  await button(bruno, 'No, conservarlo').click();
  await button(bruno, 'Eliminar «Viaje Orden» de tus grupos').click();
  await button(bruno, 'Continuar').click();
  await look(bruno, 'eliminar-2');
  await button(bruno, 'Sí, eliminarlo').click();
  await bruno.getByText('«Viaje Orden» ya no está en tus grupos').waitFor();
  check((await button(bruno, 'Subir «Viaje Orden»').count()) === 0, 'el grupo desaparece de la lista de Bruno');
  check(
    inside(brunoId, 'Viaje Orden') === '' && inside(anaId, 'Viaje Orden') === 'owner',
    'Bruno está fuera y Ana sigue dentro',
  );

  // Quien lo lleva elige antes quién se queda a cargo. Si la red falla, no se pierde nada y se puede repetir.
  await button(wide, 'Eliminar «Pareja Orden» de tus grupos').click();
  await button(wide, 'Continuar').click();
  await visible(wide.getByRole('alert')).first().waitFor();
  await wide.getByRole('radio', { name: /^Bruno/ }).click();
  await look(wide, 'eliminar-relevo');
  await button(wide, 'Continuar').click();
  await wide.waitForTimeout(800);
  await wide.route('**/rpc/salir_del_grupo', (r) => r.abort());
  await button(wide, 'Sí, eliminarlo').click();
  await visible(wide.getByRole('alert')).first().waitFor();
  check(inside(anaId, 'Pareja Orden') === 'admin', 'si falla la salida, Ana sigue dentro');
  await wide.unroute('**/rpc/salir_del_grupo');
  await button(wide, 'Sí, eliminarlo').click();
  await wide.getByText('«Pareja Orden» ya no está en tus grupos').waitFor();
  check(
    inside(anaId, 'Pareja Orden') === '' && inside(brunoId, 'Pareja Orden') === 'owner',
    'Ana está fuera y Bruno lo lleva',
  );

  // El menú está en todas partes, entero, y lleva a su pestaña desde cualquier sitio.
  const g1 = id['Piso Orden'];
  for (const [who, p] of [
    ['móvil', ana],
    ['escritorio', wide],
  ]) {
    const { height } = p.viewportSize();
    const missing = [];
    const paths = ['', '/saldos', '/liquidar', '/invitar', '/ajustes', '/gasto/nuevo', '/buscar', '/estadisticas'];
    for (const path of [
      ...paths.map((x) => `/grupos/${g1}${x}`),
      ...[
        '/movimientos',
        '/movimientos/reglas',
        '/ajustes',
        '/perfil/editar',
        '/ayuda',
        '/seguridad',
        '/legal/privacidad',
      ],
    ]) {
      await p.goto(BASE + path);
      const tabs = p.getByRole('tab');
      await tabs.first().waitFor();
      await p.waitForTimeout(500);
      const boxes = await Promise.all([0, 1, 2].map((i) => tabs.nth(i).boundingBox()));
      const fits = boxes.every((r) => r && r.height >= 44 && r.y >= 0 && r.y + r.height <= height);
      if ((await tabs.count()) !== 3 || !fits) missing.push(path);
      if (path.endsWith('/saldos')) await look(p, `menu-${who}-saldos`);
      if (path === '/ayuda') {
        await tabs.nth(1).click();
        await p.waitForURL(/\/actividad$/);
        await tabs.nth(2).click();
        await p.waitForURL(/\/perfil$/);
        await tabs.nth(0).click();
        await button(p, 'Editar').waitFor();
      }
    }
    check(!missing.length, `${who}: el menú está entero en todas las pantallas ${missing.join(' ')}`);
  }

  // Con navegación de verdad, no se apilan pestañas; y un gasto a medias pregunta antes de irse.
  await ana.goto(BASE + '/');
  await button(ana, 'Editar').waitFor();
  await visible(ana.getByRole('button', { name: /^Casa Orden/ }))
    .first()
    .click();
  await ana.waitForURL(new RegExp(g1));
  await button(ana, 'Añadir gasto').click();
  await visible(ana.getByLabel('Importe', { exact: true }))
    .last()
    .fill('12');
  await ana.getByRole('tab').nth(2).click();
  await button(ana, 'Salir sin guardar').waitFor();
  check(ana.url().includes('gasto'), 'con un gasto a medias, el menú pregunta antes de salir');
  await look(ana, 'menu-pregunta');
  await button(ana, 'Salir sin guardar').click();
  await ana.waitForURL(/\/perfil$/);
  await ana.getByRole('tab').nth(0).click();
  await button(ana, 'Editar').waitFor();
  check((await ana.getByRole('button', { name: 'Editar', exact: true }).count()) === 1, 'hay una sola lista de grupos');

  console.log('\n== Archivados, solo en Ajustes');
  q(`update groups set archived_at = now() where id = '${g1}'`);
  await ana.goto(BASE + '/');
  await button(ana, 'Editar').waitFor();
  await ana.waitForTimeout(600);
  check((await ana.getByText(/Archivad|Casa Orden/).count()) === 0, 'un grupo archivado no sale en «Tus grupos»');
  await ana.getByRole('tab').nth(2).click();
  const gear = button(ana, 'Ajustes');
  await gear.waitFor();
  const spot = await gear.boundingBox();
  check(
    spot.width >= 44 && spot.height >= 44 && spot.y < 120 && spot.x > ana.viewportSize().width / 2,
    '«Ajustes» está arriba a la derecha y se toca bien',
  );
  check((await ana.getByText(/Cerrar sesión|Apariencia/).count()) === 0, '«Yo» no lleva ningún ajuste');
  await look(ana, 'yo');
  await gear.click();
  await ana.waitForURL(/\/ajustes$/);
  await button(ana, 'Editar perfil').waitFor();
  await look(ana, 'ajustes');
  await ana.getByRole('tab').nth(2).click();
  await ana.waitForURL(/\/perfil$/);
  await button(ana, 'Ajustes').click();
  await button(ana, 'Grupos archivados').click();
  await ana.waitForURL(/\/perfil\/archivados$/);
  await visible(ana.getByRole('button', { name: /^Casa Orden/ }))
    .first()
    .waitFor();
  await look(ana, 'archivados');
  await visible(ana.getByRole('button', { name: /^Casa Orden/ }))
    .first()
    .click();
  await ana.waitForURL(new RegExp(g1));
  await ana.goto(`${BASE}/grupos/${g1}/ajustes`);
  await button(ana, 'Recuperar grupo').click();
  await button(ana, 'Archivar grupo').waitFor();
  await ana.goto(BASE + '/');
  await visible(ana.getByRole('button', { name: /^Casa Orden/ }))
    .first()
    .waitFor();
  check(true, 'desde Ajustes se encuentra y, al recuperarlo, vuelve a la lista');

  for (const p of [ana, bruno, wide]) check(!p.errors.length, `sin errores de página ${p.errors.join(' | ')}`);
  q(`update groups set archived_at = now() where id in (${Object.values(id).map((x) => `'${x}'`)})`);
  await b.close();
  if (fails.length) {
    console.log(`\n${fails.length} fallos`);
    process.exit(1);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

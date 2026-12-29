// Lo que se ve se puede tocar: `fill` escribe en un campo aunque algo invisible lo tape; un dedo, no.
// 27/12: la mitad verde del reparto tapaba «Concepto» y nada lo vio. Se lanza después de flow.cjs (ver run.sh).
const { chromium, devices, BASE } = require('./lib.cjs');
const { execSync } = require('child_process');

const q = (sql) => execSync(`PGPASSWORD=postgres psql -h localhost -U postgres rest -Atc "${sql}"`).toString().trim();
const fails = [];
const check = (ok, what) => {
  console.log((ok ? 'OK   ' : 'FALLA') + ' ' + what);
  if (!ok) fails.push(what);
};
const field = (p, name) => p.getByLabel(name, { exact: true }).filter({ visible: true }).last();

/** Puntos a lo ancho de cada campo donde el toque se lo lleva otra cosa. */
const covered = (p) =>
  p.evaluate(() => {
    const out = [];
    for (const i of document.querySelectorAll('input')) {
      const r = i.getBoundingClientRect();
      if (!r.width || r.top < 0 || r.bottom > innerHeight || !i.checkVisibility()) continue;
      for (const at of [0.1, 0.3, 0.5, 0.7])
        for (const y of [0.25, 0.5, 0.75])
          if (document.elementFromPoint(r.x + r.width * at, r.y + r.height * y) !== i)
            out.push(`${i.getAttribute('aria-label')} (${at * 100} %, ${y * 100} %)`);
    }
    return out;
  });

(async () => {
  const g = q(
    `select group_id from group_members m join auth.users u on u.id = m.user_id where u.email = 'ana@prueba.es' and m.left_at is null
     and (select count(*) from group_members x where x.group_id = m.group_id and x.left_at is null) = 2 limit 1`,
  );
  const b = await chromium.launch();
  for (const [name, device] of [
    ['móvil', devices['iPhone 13']],
    ['móvil estrecho', { ...devices['iPhone 13'], viewport: { width: 320, height: 640 } }],
    ['escritorio', { viewport: { width: 1536, height: 730 } }],
  ]) {
    const ctx = await b.newContext({ ...device, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
    ctx.setDefaultTimeout(12000);
    const p = await ctx.newPage();
    await p.goto(BASE + '/acceso');
    await p.getByLabel('Correo').first().fill('ana@prueba.es');
    await p.getByLabel('Contraseña').first().fill('Contrasena-segura-1');
    await p.getByRole('button', { name: 'Iniciar sesión' }).last().click();
    await p.waitForURL((u) => !u.pathname.includes('acceso'));
    await p.goto(`${BASE}/grupos/${g}/gasto/nuevo`);
    await field(p, 'Importe').click();
    await p.keyboard.type('25,01');
    await p.waitForTimeout(1200); // el símbolo termina de moverse
    const list = await covered(p);
    check(!list.length, `${name}: ningún campo tapado ${list.join('; ')}`);
    const box = await field(p, 'Concepto').boundingBox();
    await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await p.keyboard.type('Pan de prueba');
    check((await field(p, 'Concepto').inputValue()) === 'Pan de prueba', `${name}: se toca «Concepto» y se escribe`);
    await ctx.close();
  }
  await b.close();
  console.log(fails.length ? `\n${fails.length} FALLOS` : '\nTODO BIEN');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

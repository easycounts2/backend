/**
 * Capturas de la portada por tipo de grupo, los gastos, el calendario y las finanzas de «Yo», con el reloj en el 18/12.
 * Uso: node scripts/plato/portada.cjs <carpeta> [nombre,nombre…] · TAMANOS=movil,320,tableta,escritorio TEMA=dark
 */
const { chromium } = require('playwright');
const fs = require('fs');
const { session, bank, URL_ } = require('./capturas.cjs');
const [, , out = '/tmp/portada', only] = process.argv;
const tab = (name) => (p) => p.getByRole('tab', { name, exact: true }).first().click();
const SHOTS = [
  ['pareja', '/grupos/casa'],
  ['piso-mios', '/grupos/piso', (p) => p.getByRole('radio', { name: 'Me afectan' }).click()],
  ['piso-porque', '/grupos/piso', (p) => p.getByRole('button', { name: 'Por qué', exact: true }).click()],
  ['en-paz', '/grupos/piso', null, 'aldia'],
  ['grupos-en-paz', '/', null, 'aldia'],
  ['grupos-vacio', '/', null, 'vacio'],
  ['pareja-acuerdo', '/grupos/casa', tab('Acuerdo')],
  ['pareja-recibos', '/grupos/casa', tab('Recibos')],
  ['pareja-mas', '/grupos/casa/mas'],
  ['pareja-repaso', '/grupos/casa/parte/review'],
  ['pareja-metas', '/grupos/casa/parte/goals'],
  ['gastos', '/grupos/casa/gastos'],
  ['copa', '/grupos/leo'],
  ['copa-hijos', '/grupos/leo/parte/children'],
  ['copa-mas', '/grupos/leo/mas'],
  ['copa-recibos', '/grupos/leo', tab('Recibos')],
  ['copa-acuerdo', '/grupos/leo', tab('Acuerdo')],
  ['copa-gastos', '/grupos/leo/gastos'],
  ['piso', '/grupos/piso'],
  ['piso-recibos', '/grupos/piso', tab('Recibos')],
  ['piso-mas', '/grupos/piso/mas'],
  ['piso-saldos', '/grupos/piso/saldos'],
  ['piso-exportar', '/grupos/piso/exportar'],
  ['piso-ajustes', '/grupos/piso/ajustes'],
  ['familia', '/grupos/familia'],
  ['viaje', '/grupos/viaje'],
  ['viaje-dias', '/grupos/viaje/parte/days'],
  ['viaje-mas', '/grupos/viaje/mas'],
  ['amigos', '/grupos/amigos'],
  ['amigos-quedadas', '/grupos/amigos/parte/days'],
  ['evento', '/grupos/evento'],
  ['evento-gasto', '/grupos/evento/parte/spend'],
  ['otro', '/grupos/otro'],
  ['estreno', '/grupos/estreno'],
  ['nuevo', '/grupos/nuevo'],
  ['entrada', '/primer-grupo'],
  ['calendario-todos', '/calendario'],
  ['yo', '/perfil'],
  ['finanzas', '/finanzas'],
  ['finanzas-abierto', '/finanzas', (p) => p.getByRole('button', { name: /^Gastado/ }).click()],
  ['finanzas-fijos', '/finanzas?ver=fijos'],
  ['finanzas-limites', '/finanzas?ver=limites'],
  ['finanzas-metas', '/finanzas?ver=metas'],
  ['finanzas-ano', '/finanzas?ver=ano'],
  ['finanzas-apunte', '/finanzas/apunte'],
  ['finanzas-fijo', '/finanzas/apunte?fijo=f3&dia=2026-12-05'],
  ['finanzas-vacio', '/finanzas', null, 'vacio'],
  ['yo-vacio', '/perfil', null, 'vacio'],
  ['grupos', '/'],
  ['actividad', '/actividad'],
  ['formulario', '/grupos/casa/gasto/nuevo'],
];
/** FOTO=<foto.jpg>: portada de «viaje», como si se hubiera elegido en este dispositivo. */
const cover = process.env.FOTO
  ? {
      [`easycounts.cache.${session.user.id}.portada.viaje`]: `data:image/jpeg;base64,${fs.readFileSync(process.env.FOTO, 'base64')}`,
    }
  : {};
const SIZES = {
  movil: { width: 390, height: 844 },
  bajo: { width: 390, height: 664 },
  largo: { width: 390, height: 2400 },
  320: { width: 320, height: 640 },
  tableta: { width: 820, height: 1100 },
  escritorio: { width: 1280, height: 800 },
};

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  const sizes = (process.env.TAMANOS ?? 'movil').split(',');
  const jobs = SHOTS.filter(([n]) => !only || only.split(',').includes(n)).flatMap((s) => sizes.map((z) => [s, z]));
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const [[name, path, act, scene = 'portada'], size] = job;
      const ctx = await browser.newContext({
        viewport: SIZES[size],
        locale: process.env.IDIOMA ?? 'es-ES',
        timezoneId: 'Europe/Madrid',
        colorScheme: process.env.TEMA ?? 'light',
        reducedMotion: 'reduce',
      });
      await ctx.addInitScript(
        ([s, extra]) => {
          for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
          localStorage.setItem('sb-localhost-auth-token', s);
        },
        [JSON.stringify(session), { ...bank, ...cover }],
      );
      await ctx.addCookies([{ name: 'plato', value: `p-${size}-${name}.${scene}`, url: URL_ }]);
      const page = await ctx.newPage();
      await page.clock.setFixedTime(new Date('2026-12-18T11:00:00+01:00'));
      page.on('pageerror', (e) => console.log(`${name}: ${e.message}`));
      await page.goto(URL_ + path, { waitUntil: 'load' });
      await page.waitForTimeout(1500);
      if (act) {
        await act(page).catch((e) => console.log(`${name}: ${e.message.split('\n')[0]}`));
        await page.waitForTimeout(500);
      }
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (wide > 0) console.log(`${size}-${name}: se sale ${wide}px`);
      await page.screenshot({ path: `${out}/${size}-${name}.png` });
      await ctx.close();
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  await browser.close();
}
main();

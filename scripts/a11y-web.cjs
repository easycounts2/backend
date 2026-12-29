/**
 * Revisión automática de accesibilidad de la web (axe-core, WCAG 2.1 A y AA) y de reflujo a 320 px.
 * Uso: npx expo export -p web --output-dir /tmp/webout && (cd /tmp/webout && python3 -m http.server 8099) &
 *      node scripts/a11y-web.cjs [light|dark] [ancho]
 * Recorre las pantallas que se abren sin cuenta (bienvenida, demo, acceso, modo local) y termina
 * con código 1 si hay alguna incidencia. No sustituye la prueba con VoiceOver/TalkBack.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const [, , scheme = 'light', width = '390'] = process.argv;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +width, height: 844 }, locale: 'es-ES', colorScheme: scheme });
  const out = {};
  const audit = async (name) => {
    await p.waitForTimeout(1200);
    await p.evaluate(axeSrc); // addScriptTag lo bloquea la política de contenido de la página
    const r = await p.evaluate(async () =>
      (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        n: v.nodes.length,
        ex: v.nodes.slice(0, 3).map((x) => x.target.join(' ') + ' :: ' + (x.failureSummary || '').split('\n')[1]),
      })),
    );
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (overflow > 0) r.push({ id: 'reflow-horizontal', impact: 'serious', n: overflow, ex: [] });
    out[name] = r;
  };
  await p.goto('http://localhost:8099/', { waitUntil: 'networkidle' });
  await audit('bienvenida');
  await p.getByText('Ver una demo sin registrarte').click();
  await audit('demo');
  await p.goBack();
  await p.waitForTimeout(800);
  await p.getByText('Saltar', { exact: true }).click();
  await audit('acceso');
  await p.getByText('Entrar en modo local').click();
  await p.waitForTimeout(1500);
  await audit('grupos');
  const go = async (u) => {
    await p.evaluate((u) => {
      history.pushState({}, '', u);
      dispatchEvent(new PopStateEvent('popstate'));
    }, u);
  };
  for (const u of [
    '/grupos/nuevo',
    '/movimientos',
    '/actividad',
    '/perfil',
    '/ajustes',
    '/perfil/editar',
    '/perfil/borrar-cuenta',
    '/legal/privacidad',
  ]) {
    await go(u);
    await audit(u);
  }
  console.log(JSON.stringify(out, null, 1));
  await b.close();
  if (Object.values(out).some((v) => v.length)) process.exit(1);
})();

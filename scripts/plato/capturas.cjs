/* global Buffer */
/**
 * Capturas de las pantallas principales contra el plató (ver servidor.mjs).
 * Uso: node scripts/plato/capturas.cjs <carpeta> [nombre,nombre…]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const URL_ = 'http://localhost:8098';
const ME = '00000000-0000-4000-8000-000000000001';
const [, , out = '/tmp/capturas', only] = process.argv;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 864000;
const user = {
  id: ME,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'alex@example.com',
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: '2026-12-01T10:00:00Z',
};
const session = {
  access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ME, exp, role: 'authenticated' })}.plato`,
  refresh_token: 'plato',
  token_type: 'bearer',
  expires_in: 864000,
  expires_at: exp,
  user,
};
const bank = { [`easycounts.onboarding.${ME}`]: '1' };

// [nombre, ruta, { escena, sinSesion, antes(page) }]
const SHOTS = [
  ['bienvenida', '/', { anon: 1 }],
  ['acceso', '/acceso', { anon: 1 }],
  ['registro', '/registro', { anon: 1 }],
  ['demo', '/demo', { anon: 1 }],
  ['grupos', '/'],
  ['grupos-vacio', '/', { scene: 'vacio' }],
  ['grupo', '/grupos/piso'],
  ['grupo-liquidar', '/grupos/piso', { scene: 'liquidar' }],
  ['grupo-al-dia', '/grupos/piso', { scene: 'aldia' }],
  ['aprobar', '/grupos/piso/gasto/mercado'],
  [
    'aprobar-hecho',
    '/grupos/piso/gasto/mercado',
    { act: (p) => p.getByRole('button', { name: 'Aceptar', exact: true }).click() },
  ],
  ['gasto-nuevo', '/grupos/piso/gasto/nuevo'],
  [
    'gasto-escrito',
    '/grupos/piso/gasto/nuevo',
    {
      act: async (p) => {
        await p.getByLabel('Importe', { exact: true }).fill('84,20');
        await p.getByLabel('Concepto', { exact: true }).fill('Cena de vecinos');
      },
    },
  ],
  ['bienvenida-2', '/bienvenida', { anon: 1, act: (p) => p.getByRole('button', { name: 'Siguiente' }).click() }],
  ['bienvenida-3', '/bienvenida', { anon: 1, act: (p) => p.getByRole('button', { name: 'Saltar' }).click() }],
  [
    'demo-fin',
    '/demo',
    {
      anon: 1,
      act: async (p) => {
        await p.getByRole('button', { name: /^Simular que acepta/ }).click();
        for (let i = 0; i < 2; i++) await p.getByRole('button', { name: 'Simular el pago' }).click();
      },
    },
  ],
  ['primer-grupo', '/primer-grupo', { scene: 'vacio' }],
  ['empezar', '/empezar', { scene: 'vacio' }],
  ['grupo-nuevo', '/grupos/nuevo'],
  ['ajustes', '/grupos/piso/ajustes'],
  ['reglas', '/grupos/piso/reglas'],
  ['recurrentes', '/grupos/piso/recurrentes'],
  ['informe-pendiente', '/grupos/piso/informe', { scene: 'mediador' }],
  ['informe-activo', '/grupos/piso/informe', { scene: 'mediador-activo' }],
  ['presupuesto', '/grupos/piso/presupuesto'],
  ['estadisticas', '/grupos/piso/estadisticas'],
  ['informe', '/grupos/piso/informe'],
  ['editar-perfil', '/perfil/editar'],
  ['conectar', '/movimientos/conectar'],
  ['invitar-enlace', '/grupos/piso/invitar', { act: (p) => p.getByRole('button', { name: 'Crear enlace' }).click() }],
  ['liquidar', '/grupos/piso/liquidar', { scene: 'liquidar' }],
  [
    'liquidar-revisar',
    '/grupos/piso/liquidar',
    { scene: 'liquidar', act: (p) => p.getByRole('button', { name: 'Revisar' }).click() },
  ],
  [
    'liquidar-hecho',
    '/grupos/piso/liquidar',
    {
      scene: 'liquidar',
      act: async (p) => {
        await p.getByRole('button', { name: 'Revisar' }).click();
        await p.getByRole('button', { name: 'Sí, registrar' }).click();
      },
    },
  ],
  ['saldos', '/grupos/piso/saldos', { scene: 'liquidar' }],
  ['saldos-al-dia', '/grupos/piso/saldos', { scene: 'aldia' }],
  [
    'rechazar',
    '/grupos/piso/gasto/mercado',
    { act: (p) => p.getByRole('button', { name: 'Rechazar', exact: true }).click() },
  ],
  ['invitar', '/grupos/piso/invitar'],
  ['unirse', '/unirse/ejemploPlatoIQgudkid6XdHlZTlNhmv1p0001', { anon: 1, scene: 'invitado' }],
  ['movimientos-vacio', '/movimientos'],
  [
    'movimientos',
    '/movimientos',
    {
      act: async (p) => {
        await p.getByRole('button', { name: 'Probar con datos de ejemplo' }).click();
        await p.getByRole('checkbox').first().click();
        await p.getByRole('checkbox').nth(1).click();
        await p
          .getByRole('button', { name: /Permitir|Conectar|Dar/ })
          .last()
          .click();
      },
    },
  ],
  ['actividad', '/actividad'],
  ['perfil', '/perfil'],
  ['perfil-discreto', '/grupos/piso', { discreet: 1 }],
  ['borrar-cuenta', '/perfil/borrar-cuenta'],
];
const SIZES = { movil: { width: 390, height: 844 }, escritorio: { width: 1280, height: 800 } };

module.exports = { session, bank, URL_, SHOTS, SIZES };
async function main() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  const list = SHOTS.filter(([n]) => !only || only.split(',').includes(n));
  // Cada captura usa su propia copia de los datos (cookie `plato`), así que van varias a la vez.
  const jobs = list.flatMap((s) => Object.entries(SIZES).map((z) => [s, z]));
  const worker = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const [[name, path, o = {}], [size, viewport]] = job;
      const ctx = await browser.newContext({
        viewport,
        locale: 'es-ES',
        timezoneId: 'Europe/Madrid',
        colorScheme: process.env.TEMA ?? 'light',
        deviceScaleFactor: size === 'movil' ? 2 : 1,
      });
      await ctx.addInitScript(
        ([s, extra, anon, discreet]) => {
          for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
          if (!anon) localStorage.setItem('sb-localhost-auth-token', s);
          if (discreet) localStorage.setItem('easycounts.discreet', '1');
        },
        [JSON.stringify(session), bank, !!o.anon, !!o.discreet],
      );
      const key = `${size}-${name}`;
      await ctx.addCookies([{ name: 'plato', value: `${key}.${o.scene ?? 'pendiente'}`, url: URL_ }]);
      await fetch(`${URL_}/__olvida/${key}.${o.scene ?? 'pendiente'}`, { method: 'POST' });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log(`${name}: ${e.message}`));
      await page.goto(URL_ + path, { waitUntil: 'load' });
      await page.waitForTimeout(+(process.env.ESPERA ?? 1600));
      if (o.act) {
        await o.act(page).catch((e) => console.log(`${name}: ${e.message.split('\n')[0]}`));
        await page.waitForTimeout(1500);
      }
      await page.screenshot({ path: `${out}/${size}-${name}.png` });
      await ctx.close();
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  await browser.close();
}

if (require.main === module) main();

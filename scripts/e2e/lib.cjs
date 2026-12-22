const { chromium, devices } = require('playwright');
const BASE = 'http://localhost:8124';
async function person(browser, name) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') page.errors.push('console: ' + m.text().slice(0, 200));
  });
  page.label = name;
  return page;
}
let n = 0;
async function shot(page, name) {
  n++;
  const f = `${process.env.SHOTS || '/tmp/e2e/shots'}/${String(n).padStart(2, '0')}-${page.label}-${name}.png`;
  await page.waitForTimeout(600);
  await page.screenshot({ path: f });
  return f;
}
async function text(page) {
  return (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 1500);
}
module.exports = { chromium, BASE, person, shot, text };

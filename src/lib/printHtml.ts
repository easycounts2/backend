/**
 * Imprimir un documento propio desde la web. `expo-print` en el navegador ignora el HTML y saca la
 * pantalla de la app, así que el «PDF» salía sin el informe.
 *
 * Va en esta misma página y no en un marco ni en otra pestaña: Safari en iPhone no imprime bien los
 * marcos, y una pestaña nueva se bloquea. En pantalla no se ve; al imprimir se ve solo eso. El Shadow DOM
 * evita que los estilos del informe toquen la app, y al revés.
 */
const ID = 'print-sheet';

export function printHtml(html: string): void {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  document.getElementById(ID)?.remove();

  const host = document.createElement('div');
  host.id = ID;
  host.lang = doc.documentElement.lang;
  const css = [...doc.querySelectorAll('style')].map((s) => s.textContent ?? '').join('\n');
  const style = document.createElement('style');
  style.textContent = `${css.replace(/(^|[\s}])body\s*\{/g, '$1:host{')}\n:host{display:block;background:#fff}`;
  const page = document.createElement('style');
  page.textContent = `@media screen{#${ID}{display:none!important}}
@media print{html,body{height:auto!important;overflow:visible!important;background:#fff!important}
body>:not(#${ID}){display:none!important}}`;
  host.attachShadow({ mode: 'open' }).append(style, ...doc.body.childNodes);
  host.append(page);
  document.body.append(host);

  // El navegador propone el título como nombre del PDF.
  const title = document.title;
  document.title = doc.title || title;
  window.addEventListener('afterprint', () => (document.title = title), { once: true });
  window.print();
}

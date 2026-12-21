import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

/**
 * Documento HTML de la web (solo al generar las páginas estáticas). Igual que el de Expo SDK 58,
 * con idioma, título y descripción para lectores de pantalla y buscadores (WCAG 2.4.2 y 3.1.1).
 * Si el dispositivo está en inglés, src/app/_layout.tsx cambia `lang` al cargar.
 * Hay que mantener headNodes y bodyNodes: son los scripts y estilos de la app.
 */
export default function Root({ children }: PropsWithChildren) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();
  return (
    <html {...htmlAttributes} lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>easycounts · Tus cuentas, claras. Sin discutir.</title>
        <meta
          name="description"
          content="Gastos compartidos para familias, parejas y pisos. Tus cuentas, claras. Sin discutir."
        />
        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}

import type { TabIconName } from '@/components/TabIcon';

/** Qué pestaña del menú se marca en cada dirección: la que la persona tocó para llegar. */
export function tabFor(path: string): TabIconName {
  const [, first] = path.split('/');
  if (first === 'calendario') return 'calendar';
  if (first === 'actividad') return 'activity';
  if (
    [
      'perfil',
      'dinero',
      'finanzas',
      'ajustes',
      'ayuda',
      'seguridad',
      'legal',
      'denunciar',
      'sin-cuenta',
      'borrar-cuenta',
      'verificar',
    ].includes(first)
  )
    return 'profile';
  return 'groups';
}

/**
 * Lo único sin menú: la entrada de quien acaba de registrarse (película y primer grupo), la vuelta de un enlace
 * de acceso y el informe de solo lectura, donde salir sin querer haría perder el enlace.
 */
export const withoutBar = (path: string) =>
  ['pelicula', 'primer-grupo', 'auth', 'mediador', 'nueva-contrasena', 'consentimientos'].includes(path.split('/')[1]);

/** El grupo en el que se está, para que «+» apunte ahí. Sin identificador (crear un grupo), ninguno. */
export const groupIn = (path: string): string | null => {
  const id = /^\/grupos\/([^/]+)/.exec(path)?.[1];
  return id && id !== 'nuevo' ? id : null;
};

/** Ya se está apuntando un gasto: «+» no abre otro encima. */
export const addingExpense = (path: string) => path === '/gasto' || path.endsWith('/gasto/nuevo');

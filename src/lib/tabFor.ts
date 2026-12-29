import type { TabIconName } from '@/components/TabIcon';

/** Qué pestaña del menú se marca en cada dirección: la que la persona tocó para llegar. */
export function tabFor(path: string): TabIconName {
  const [, first] = path.split('/');
  if (['actividad', 'movimientos'].includes(first)) return 'activity';
  if (
    [
      'perfil',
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

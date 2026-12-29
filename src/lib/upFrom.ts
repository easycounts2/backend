import { router } from 'expo-router';

/**
 * A dónde lleva «Volver» cuando no hay historial: al abrir un enlace, recargar la página
 * o abrir la web instalada directamente en una pantalla interior. Sin esto, en la web
 * instalada (sin botón atrás del navegador) la persona se quedaba encerrada.
 */
export function upFrom(routeName: string, params: Record<string, unknown> | undefined): string {
  const id = typeof params?.id === 'string' ? params.id : undefined;
  if (id && routeName.startsWith('grupos/[id]/') && routeName !== 'grupos/[id]/index') return `/grupos/${id}`;
  // «Crear cuenta» se ofrece en «Yo»; lo demás de la cuenta cuelga de Ajustes.
  if (routeName === 'ajustes' || routeName === 'finanzas/index' || routeName === 'perfil/crear-cuenta')
    return '/perfil';
  if (routeName.startsWith('finanzas/')) return '/finanzas';
  if (routeName.startsWith('perfil/')) return '/ajustes';
  // Se entra desde «+», que está en todas partes: no hay una pantalla que sea la suya.
  if (routeName === 'movimientos/index') return '/';
  if (routeName.startsWith('movimientos/')) return '/movimientos';
  return '/';
}

/** Vuelve atrás si hay historial; si no (enlace, recarga, web instalada), sube a `to`. */
export function goBackOr(to: string) {
  if (router.canGoBack()) router.back();
  else router.replace(to as never);
}

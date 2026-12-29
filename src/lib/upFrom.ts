import { router } from 'expo-router';

/**
 * A dónde lleva «Volver» cuando no hay historial: al abrir un enlace, recargar la página
 * o abrir la web instalada directamente en una pantalla interior. Sin esto, en la web
 * instalada (sin botón atrás del navegador) la persona se quedaba encerrada.
 */
export function upFrom(routeName: string, params: Record<string, unknown> | undefined): string {
  const id = typeof params?.id === 'string' ? params.id : undefined;
  if (id && routeName.startsWith('grupos/[id]/') && routeName !== 'grupos/[id]/index') return `/grupos/${id}`;
  if (routeName.startsWith('perfil/')) return '/perfil';
  if (routeName === 'movimientos/index') return '/actividad';
  if (routeName.startsWith('movimientos/')) return '/movimientos';
  return '/';
}

/** Vuelve atrás si hay historial; si no (enlace, recarga, web instalada), sube a `to`. */
export function goBackOr(to: string) {
  if (router.canGoBack()) router.back();
  else router.replace(to as never);
}

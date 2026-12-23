import { t } from '@/i18n';
import { goBackOr } from '@/lib/upFrom';

import { Button, Notice, Screen, Spinner } from './ui';

/**
 * Pantalla de carga o de fallo de carga. Nunca deja un indicador girando para siempre:
 * si ya no carga y no hay datos, explica qué pasa y ofrece reintentar o volver.
 */
export function LoadState({
  loading,
  error,
  onRetry,
  backTo = '/',
}: {
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** A dónde vuelve si se entró directamente con un enlace. */
  backTo?: string;
}) {
  if (loading) {
    return (
      <Screen>
        <Spinner accessibilityLabel={t.common.loading} />
      </Screen>
    );
  }
  return (
    <Screen>
      <Notice message={error ?? t.groups.detail.notFound} />
      {onRetry ? <Button label={t.common.retry} variant="secondary" onPress={onRetry} /> : null}
      <Button label={t.common.back} variant="ghost" onPress={() => goBackOr(backTo)} />
    </Screen>
  );
}

import { router } from 'expo-router';

import { t } from '@/i18n';

import { Button, Notice, Screen, Spinner } from './ui';

/**
 * Pantalla de carga o de fallo de carga. Nunca deja un indicador girando para siempre:
 * si ya no carga y no hay datos, explica qué pasa y ofrece reintentar o volver.
 */
export function LoadState({
  loading,
  error,
  onRetry,
}: {
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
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
      <Button
        label={t.common.back}
        variant="ghost"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
    </Screen>
  );
}

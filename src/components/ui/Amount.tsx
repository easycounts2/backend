import { CurrencyCode, formatCents } from '@/domain';
import { useDiscreet, VEILED } from '@/lib/discreet';
import { useTheme } from '@/theme';
import { t } from '@/i18n';

import { Text } from './Text';

/** Importe con color según signo: verde si te deben, cálido si debes. */
export function Amount({
  cents,
  currency = 'EUR',
  signed = false,
}: {
  cents: number;
  currency?: CurrencyCode;
  signed?: boolean;
}) {
  const { colors } = useTheme();
  const color = !signed || cents === 0 ? colors.text : cents > 0 ? colors.positive : colors.negative;
  const prefix = signed && cents > 0 ? '+' : '';
  const { hidden } = useDiscreet();
  if (hidden)
    return (
      <Text variant="amount" tone="muted" accessibilityLabel={t.design.hiddenAmount}>
        {VEILED}
      </Text>
    );
  return (
    <Text variant="amount" style={{ color }}>
      {prefix}
      {formatCents(cents, currency)}
    </Text>
  );
}

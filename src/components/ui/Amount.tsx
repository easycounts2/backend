import { CurrencyCode, formatCents } from '@/domain';
import { useTheme } from '@/theme';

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
  return (
    <Text variant="amount" style={{ color }}>
      {prefix}
      {formatCents(cents, currency)}
    </Text>
  );
}

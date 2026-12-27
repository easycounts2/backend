import { View } from 'react-native';

import { Checkbox, Text } from '@/components/ui';
import { t } from '@/i18n';

/**
 * «Tengo 18 años o más», sin marcar y sin fecha de nacimiento: es todo lo que hace falta saber.
 * `missing` enseña por qué no se sigue, después de intentarlo. El servidor lo comprueba también.
 */
export function AgeCheck({
  checked,
  onChange,
  missing,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  missing: boolean;
}) {
  return (
    <View>
      <Checkbox label={t.consent.age} checked={checked} onChange={onChange} invalid={missing && !checked} />
      {missing && !checked ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {t.consent.ageRequired}
        </Text>
      ) : null}
    </View>
  );
}

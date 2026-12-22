import { useWindowDimensions, View } from 'react-native';

import { Button, Text } from '@/components/ui';
import { formatCents } from '@/domain';
import { GroupCircle } from '@/features/ledger/GroupCircle';
import { t } from '@/i18n';

import type { Datos } from './datos';

/** B · Objeto vivo: el círculo partido ES la interfaz. Arriba, cómo estás; abajo, qué toca. */
export function ObjetoB({ d }: { d: Datos }) {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const size = wide ? 480 : Math.min(width - 32, 400);
  const circle = (
    <View style={{ gap: 20, alignItems: 'center' }}>
      <GroupCircle
        groupId={d.id}
        size={size}
        net={d.neto}
        currency={d.divisa}
        step={d.paso}
        apart={d.apart}
        shift={d.shift}
        name={d.quien}
      />
      <Text variant="caption" tone="muted">
        {d.paso.kind === 'decide' ? t.circle.joinDecide : d.paso.kind === 'settle' ? t.circle.joinSettle : ' '}
      </Text>
    </View>
  );
  const list = (
    <View style={{ gap: 6, flex: wide ? 1 : undefined, maxWidth: 420 }}>
      <Button label="Añadir gasto" />
      {d.gastos.slice(0, 6).map((e) => (
        <View key={e.id} style={{ flexDirection: 'row', minHeight: 48, alignItems: 'center' }}>
          <Text variant="bodyStrong" style={{ flex: 1 }}>
            {e.description}
          </Text>
          <Text variant="amount">{formatCents(e.amount_cents, d.divisa)}</Text>
        </View>
      ))}
    </View>
  );
  return (
    <View style={{ padding: 16, paddingTop: 28, gap: 24 }}>
      <Text variant="display" style={{ paddingHorizontal: 4 }}>
        {d.nombre}
      </Text>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: 96, justifyContent: 'center', alignItems: 'center' }}>
          {circle}
          {list}
        </View>
      ) : (
        <>
          {circle}
          {list}
        </>
      )}
    </View>
  );
}

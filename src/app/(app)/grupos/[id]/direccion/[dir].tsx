import { useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import { groupCircleState } from '@/components/brand';
import { CalmaC } from '@/features/direcciones/C';
import type { Datos } from '@/features/direcciones/datos';
import { EditorialA } from '@/features/direcciones/A';
import { ObjetoB } from '@/features/direcciones/B';
import { useLedger } from '@/features/expenses/hooks';
import { netOf } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { activeMembers, myMember } from '@/features/groups/rules';
import { nextStep } from '@/features/ledger/nextStep';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/theme';

/** Comparador de las tres direcciones (docs/DISENO.md §8.2) con los datos reales del grupo. Temporal. */
export default function Direccion() {
  const { id, dir } = useLocalSearchParams<{ id: string; dir: string }>();
  const { session } = useAuth();
  const { colors } = useTheme();
  const { data: group } = useGroup(id);
  const { data } = useLedger(id);
  if (!group || !data.balances.length) return null;
  const me = myMember(group, session?.user.id ?? null);
  const { apart, shift } = groupCircleState(data.balances, data.expenses);
  const d: Datos = {
    id: group.id,
    nombre: group.name,
    tipo: t.groups.kinds[group.kind],
    divisa: group.currency,
    neto: netOf(data.balances, me?.id),
    paso: nextStep(data.expenses, data.balances, me?.id),
    apart,
    shift,
    gastos: data.expenses,
    quien: (m) => group.members.find((x) => x.id === m)?.display_name ?? '?',
    personas: activeMembers(group).map((m) => m.display_name),
  };
  return (
    <ScrollView style={{ backgroundColor: colors.background }}>
      {dir === 'a' ? <EditorialA d={d} /> : dir === 'c' ? <CalmaC d={d} /> : <ObjetoB d={d} />}
    </ScrollView>
  );
}

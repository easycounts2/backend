import * as Crypto from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, ListRow, Rule, Section } from '@/components/ui';
import type { Group } from '@/features/groups/types';
import { t } from '@/i18n';
import { useMoney } from '@/lib/discreet';
import { space } from '@/theme';

import { isRunning } from './agreement';
import { deleteRecurring, makeRecurring } from './api';
import { RepeatChoice } from './RepeatChoice';
import { repeatBlock, stoppedBy } from './recurring';
import { formatDateEs } from './rules';
import type { Expense, Recurrence, RecurringExpense } from './types';
import { useAgreement } from './useAgreement';

interface Props {
  expense: Expense;
  group: Group;
  rule: RecurringExpense | null | undefined;
  /** Puede marcarlo: quien lo apuntó o quien administra. */
  canMake: boolean;
  /** Puede pararlo: quien creó la regla o quien administra. */
  canStop: boolean;
  fraction: number;
  busy: boolean;
  act: (fn: () => Promise<unknown>, ok: string) => Promise<void>;
}

/** En la ficha del gasto: hacer que se repita o, si ya se repite, cuándo vuelve y cómo pararlo. */
export function RepeatSection({ expense, group, rule, canMake, canStop, fraction, busy, act }: Props) {
  const r = t.expenses.repeat;
  const money = useMoney();
  const { agreement } = useAgreement(group.id);
  const [open, setOpen] = useState(false);
  const [askStop, setAskStop] = useState(false);
  const [frequency, setFrequency] = useState<Recurrence>('monthly');
  /** La misma en cada reintento de este gasto a esta frecuencia: un corte de red no crea dos reglas. */
  const attempt = useRef<{ of: string; key: string } | null>(null);

  if (rule === undefined) return null;

  if (rule) {
    const stopped = stoppedBy(rule, group.members);
    return (
      <Section label={r.title}>
        <ListRow
          icon="recurrente"
          label={r.every[rule.frequency]}
          hint={
            stopped
              ? t.expenses.recurring.stopped[stopped === 'payer' ? 'payerShort' : 'creatorShort']
              : rule.active
                ? t.expenses.recurring.next(formatDateEs(rule.next_on))
                : t.expenses.recurring.paused
          }
        />
        <Rule />
        <ListRow
          label={canStop ? r.manage : t.expenses.recurring.title}
          hint={canStop ? r.manageHint : undefined}
          onPress={() => router.push({ pathname: '/grupos/[id]/recurrentes', params: { id: group.id } })}
        />
        {canStop ? (
          <>
            <Rule />
            <ListRow
              label={askStop ? r.stopSure : r.stop}
              hint={r.stopHint}
              danger={askStop}
              disabled={busy}
              onPress={() => {
                if (!askStop) return setAskStop(true);
                void act(() => deleteRecurring(rule.id), r.stopped).then(() => setAskStop(false));
              }}
            />
          </>
        ) : null}
      </Section>
    );
  }

  const block = repeatBlock(expense, group.members);
  // Un gasto rechazado o en disputa tiene otra cosa que resolver antes: no se ofrece repetirlo.
  if (!canMake || block === 'status') return null;

  const make = () => {
    const of = `${expense.id}.${expense.version}.${frequency}`;
    if (attempt.current?.of !== of) attempt.current = { of, key: Crypto.randomUUID() };
    const { key } = attempt.current;
    void act(async () => {
      await makeRecurring(expense, frequency, key);
      // Si más tarde se para y se vuelve a marcar, es otra decisión y lleva otra clave.
      attempt.current = null;
      setOpen(false);
    }, r.done);
  };

  return (
    <Section label={r.title}>
      <ListRow
        icon="recurrente"
        label={r.make}
        hint={block ? r.blocked[block] : r.makeHint}
        expanded={block ? undefined : open}
        onPress={block ? undefined : () => setOpen(!open)}
      />
      {open && !block ? (
        <View style={styles.choice}>
          <RepeatChoice
            frequency={frequency}
            onChange={setFrequency}
            spentAt={expense.spent_at}
            fraction={fraction}
            closed={expense.status === 'accepted'}
            autoAccept={isRunning(agreement, null)}
            converted={expense.orig_currency ? money(expense.amount_cents, expense.currency) : null}
            disabled={busy}
          />
          <Button label={r.confirm[frequency]} loading={busy} onPress={make} />
        </View>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  choice: { gap: space.sm, paddingBottom: space.lg },
});

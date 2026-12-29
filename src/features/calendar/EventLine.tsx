import { router } from 'expo-router';
import { View } from 'react-native';

import { Rule, Text } from '@/components/ui';
import { Line, Pill } from '@/features/home/parts';
import { t } from '@/i18n';
import { useMoney } from '@/lib/discreet';

import type { CalEvent } from './events';
import { say } from './words';

/** Una cosa de un día. Siempre lleva a donde se ve entera o se resuelve; aquí no se acepta ni se paga nada. */
export function EventLine({ event: e, rule = true }: { event: CalEvent; rule?: boolean }) {
  const money = useMoney();
  const { title, detail, href } = say(e);
  const amount = e.cents ? money(e.cents, e.currency) : undefined;
  const status =
    e.state === 'waiting' || e.state === 'disputed'
      ? t.home.status[e.state === 'disputed' ? 'disputed' : e.todo ? 'mine' : 'pending']
      : e.type === 'payment' && e.todo
        ? t.calendar.legend.todo
        : null;
  // Lo personal es entero tuyo: decir «tu parte» sobraría.
  const part =
    !status && e.type !== 'personal' && (e.state === 'counts' || e.state === 'coming')
      ? t.home.list.share(money(e.mine, e.currency))
      : null;
  return (
    <View>
      <Line
        title={title}
        detail={detail}
        amount={amount}
        side={
          status ? (
            <Pill label={status} strong={e.todo} />
          ) : part ? (
            <Text variant="caption" tone="muted">
              {part}
            </Text>
          ) : null
        }
        label={[title, amount, detail, status ?? part].filter(Boolean).join(', ')}
        onPress={() => router.push(href)}
      />
      {rule ? <Rule /> : null}
    </View>
  );
}

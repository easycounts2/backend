import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RadioList } from '@/components/RadioList';
import { Button, Notice, Text } from '@/components/ui';
import type { CurrencyCode } from '@/domain';
import { t } from '@/i18n';
import { useMoney } from '@/lib/discreet';
import { space } from '@/theme';

import { changeRole, groupErrorMessage, leaveGroup } from './api';
import { heirs, myMember } from './rules';
import type { Group } from './types';

/** Lo que tarda en valer «Sí, eliminarlo»: más que un doble toque, menos que leer la pregunta. */
const PAUSE = 700;

interface Props {
  group: Group;
  userId: string | null;
  /** Tu saldo; sin él, no se ha podido leer. */
  net?: number;
  onCancel: () => void;
  onRemoved: () => Promise<void>;
}

/**
 * Quitar un grupo de «Tus grupos», solo para ti: los demás siguen dentro y las cuentas no cambian. Se confirma dos
 * veces, y la segunda no hace caso hasta pasado un momento: un doble toque nunca elimina.
 */
export function RemoveGroup({ group, userId, net, onCancel, onRemoved }: Props) {
  const r = t.groups.remove;
  const money = useMoney();
  // Fijadas al abrir: si la lista se vuelve a leer a mitad, la pregunta no cambia.
  const [options] = useState(() => heirs(group, userId));
  const [closes] = useState(() => myMember(group, userId)?.role === 'owner' && !options.length);
  const [heir, setHeir] = useState('');
  const [handed, setHanded] = useState(false);
  const [sure, setSure] = useState(false);
  const asked = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = money(Math.abs(net ?? 0), group.currency as CurrencyCode);
  const balance = net === undefined ? r.unknown : net < 0 ? r.owe(amount) : net > 0 ? r.owed(amount) : null;

  function next() {
    if (options.length && !heir) return setError(r.heirRequired);
    setError(null);
    asked.current = Date.now();
    setSure(true);
  }

  async function go() {
    if (busy || Date.now() - asked.current < PAUSE) return;
    setBusy(true);
    setError(null);
    try {
      if (heir && !handed) {
        await changeRole(heir, 'owner');
        setHanded(true);
      }
      await leaveGroup(group.id).catch((e: { code?: string }) => {
        // Ya estaba fuera: la vez anterior llegó y se perdió la respuesta.
        if (e?.code !== 'P0002') throw e;
      });
      await onRemoved();
    } catch (e) {
      setError(groupErrorMessage(e));
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <Text variant="heading">{group.name}</Text>
      <Notice message={error} />
      <Text>{closes ? r.closes : r.body}</Text>
      {balance ? <Text variant="bodyStrong">{balance}</Text> : null}
      {sure ? (
        <>
          <Text variant="bodyStrong" accessibilityLiveRegion="assertive">
            {closes ? r.sureCloses : r.sure}
          </Text>
          <Button label={r.keep} disabled={busy} onPress={onCancel} />
          <Button label={r.go} variant="danger" loading={busy} onPress={() => void go()} />
        </>
      ) : (
        <>
          {options.length ? (
            <RadioList
              label={r.heir}
              options={options.map((m) => ({ value: m.id, label: m.display_name, hint: t.groups.roles[m.role] }))}
              value={heir}
              onChange={(v) => {
                setHeir(v);
                setError(null);
              }}
            />
          ) : null}
          <Button label={r.next} onPress={next} />
          <Button label={t.groups.order.cancel} variant="ghost" onPress={onCancel} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg } });

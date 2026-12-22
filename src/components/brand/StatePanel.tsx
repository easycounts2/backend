import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Odometer } from '@/components/ui/Odometer';
import { Text } from '@/components/ui/Text';
import { type CurrencyCode, formatCents } from '@/domain';
import { useDiscreet, VEILED } from '@/lib/discreet';
import { t } from '@/i18n';
import { type Field, fonts, motion, radius, space, useTheme } from '@/theme';

import { ColorField, useSettled } from './ColorField';
import { type PanelState, panelField, panelVariant } from './panel';
import { SplitCircle } from './SplitCircle';

const CIRCLE = 72;

interface Props {
  state: PanelState;
  /** Tu saldo con signo: positivo, a tu favor. */
  cents: number;
  currency?: CurrencyCode;
  /** Gastos pendientes de aceptar. */
  pending: number;
  apart: number;
  shift: number;
  /** Arriba a la derecha (p. ej. ocultar importes). Recibe los colores del campo. */
  action?: (ink: Field) => ReactNode;
}

/**
 * Tu saldo, como un cartel de campaña: campo de color entero, cifra enorme y el círculo partido.
 * El color dice el estado del grupo (menta pendiente, pino por liquidar, albaricoque saldado) y
 * la etiqueta lo dice también con palabras: el color nunca es la única señal.
 */
export function StatePanel({ state, cents, currency = 'EUR', pending, apart, shift, action }: Props) {
  const { fields } = useTheme();
  const { hidden } = useDiscreet();
  const { width } = useWindowDimensions();
  // Con importes ocultos, el panel es neutro: ni el color ni el círculo delatan el estado.
  const name = hidden ? 'velo' : panelField(state);
  const field = fields[name];
  const ink = useSettled(field, motion.fast);
  const square = state === 'square' && !hidden;
  const amount = formatCents(Math.abs(cents), currency);
  const line =
    state === 'empty' ? t.design.empty : cents > 0 ? t.design.inFavor : cents < 0 ? t.design.toPay : t.design.even;
  const status = t.design.groupOpen(pending);

  return (
    <View style={styles.panel}>
      <ColorField color={field.bg} origin={{ right: space.xl + CIRCLE / 2, y: 190 }} />
      <View style={styles.row}>
        <Text variant="label" style={[styles.flex, { color: ink.muted }]}>
          {t.expenses.balances.you}
        </Text>
        {action?.(ink)}
      </View>
      <View style={styles.figure}>
        {square ? (
          <Text variant="hero" style={{ color: ink.text }}>
            {t.design.square}
          </Text>
        ) : (
          <Odometer
            cents={Math.abs(cents)}
            currency={currency}
            variant={panelVariant(hidden ? VEILED : amount, width)}
            color={ink.text}
            figure
          />
        )}
        <Text style={{ color: ink.text }}>{hidden ? t.design.veiled : square ? t.design.squareLine : line}</Text>
      </View>
      <View style={styles.foot}>
        <View style={styles.flex}>
          {hidden || square || state === 'empty' ? null : (
            <View style={[styles.pill, { backgroundColor: ink.pill }]}>
              <Text variant="caption" style={[styles.pillText, { color: ink.onPill }]}>
                {status}
              </Text>
            </View>
          )}
        </View>
        <SplitCircle
          size={CIRCLE}
          apart={hidden ? 0 : apart}
          shift={hidden ? 0 : shift}
          settle={square}
          top={ink.top}
          bottom={ink.bottom}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.panel, overflow: 'hidden', padding: space.xl, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 24 },
  flex: { flex: 1 },
  // Alto fijo de la cifra: al ocultar importes o quedar al día, el panel no salta.
  figure: { gap: space.xs, minHeight: 88, justifyContent: 'flex-end' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  pill: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 },
  pillText: { fontFamily: fonts.semibold },
});

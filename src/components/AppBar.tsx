import { router, usePathname } from 'expo-router';
import { Fragment, type PropsWithChildren, useEffect, useMemo, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Logo, Text } from '@/components/ui';
import { writableGroups } from '@/features/expenses/entry';
import type { Group } from '@/features/groups/types';
import { useAttention } from '@/features/ledger/attention';
import { t } from '@/i18n';
import { useAppLock } from '@/lib/appLock';
import { useAuth } from '@/lib/auth';
import { useDocked } from '@/lib/dock';
import { peek } from '@/lib/offlineCache';
import { addingExpense, groupIn, tabFor, withoutBar } from '@/lib/tabFor';
import { fonts, radius, space, useTheme } from '@/theme';

import { TabIcon } from './TabIcon';

/** Alto del menú, sin el borde del móvil. */
export const BAR_HEIGHT = 62;
const SIDE = 96;
/** «+»: círculo que asoma por encima de la línea del menú. */
const PLUS = 56;
const RISE = 14;

/**
 * Mientras se carga la cuenta, o si toca aceptar las condiciones o poner contraseña nueva, no hay a dónde ir:
 * lo dice la parte privada de la app y el menú espera.
 */
let held = false;
const listeners = new Set<() => void>();
const hold = (next: boolean) => {
  if (held === next) return;
  held = next;
  listeners.forEach((fn) => fn());
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export function useHoldBar(on: boolean) {
  useEffect(() => {
    hold(on);
    return () => hold(false);
  }, [on]);
}

/** Dónde está el menú ahora: abajo, a un lado (escritorio) o en ninguna parte. */
export function useAppBar(): 'bottom' | 'side' | null {
  const { session, localPreview } = useAuth();
  const { locked } = useAppLock();
  const waiting = useSyncExternalStore(
    subscribe,
    () => held,
    () => false,
  );
  const wide = useWindowDimensions().width >= 1024;
  const path = usePathname();
  if (!(session || localPreview) || locked || waiting || withoutBar(path)) return null;
  return wide ? 'side' : 'bottom';
}

/**
 * El menú de la app, siempre a la vista: vive fuera de las pantallas, así que no se va al entrar en un grupo,
 * un gasto o la ayuda. Con un formulario a medias, la pantalla pregunta antes de salir, como con «Atrás».
 */
export function WithAppBar({ children }: PropsWithChildren) {
  const where = useAppBar();
  const insets = useSafeAreaInsets();
  // El menú ya deja sitio al borde del móvil: las pantallas no lo dejan otra vez.
  const inner = useMemo(
    () => (where === 'bottom' ? { ...insets, bottom: 0 } : where === 'side' ? { ...insets, left: 0 } : insets),
    [insets, where],
  );
  return (
    <View style={[styles.fill, where === 'side' && styles.row]}>
      {where === 'side' ? <Menu side /> : null}
      <View key="pantallas" style={styles.fill}>
        <SafeAreaInsetsContext.Provider value={inner}>{children}</SafeAreaInsetsContext.Provider>
      </View>
      {where === 'bottom' ? <Menu /> : null}
    </View>
  );
}

function Menu({ side = false }: { side?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const waiting = useAttention();
  const path = usePathname();
  const { session, isGuest } = useAuth();
  const open = tabFor(path);
  const busy = addingExpense(path);
  // Con una acción propia de la pantalla, «+» no compite: mismo sitio, en bruma.
  const calm = useDocked();
  const ink = calm ? colors.text : colors.onBar;
  // Sin cuenta no se apunta: en vez de un botón que no puede cumplir, no está.
  const add = isGuest ? null : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.expenses.list.add}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={() => {
        const id = groupIn(path);
        const group = id ? peek<Group>(`group.${id}`) : null;
        // En un grupo archivado, o donde solo se mira, propone otro.
        if (group && writableGroups([group], session?.user.id).length)
          router.push({ pathname: '/grupos/[id]/gasto/nuevo', params: { id: group.id } });
        else router.push('/gasto');
      }}
      style={({ pressed }) => [
        styles.plus,
        { backgroundColor: calm ? colors.primarySoft : colors.bar },
        side ? styles.plusSide : { marginTop: -RISE },
        busy ? styles.resting : null,
        pressed ? styles.pressed : null,
      ]}>
      <Svg width={26} height={26} viewBox="0 0 26 26">
        <Path d="M13 4v18M4 13h18" stroke={ink} strokeWidth={2.6} strokeLinecap="round" />
      </Svg>
    </Pressable>
  );
  const items = [
    { name: 'groups', to: '/', label: t.tabs.groups },
    { name: 'calendar', to: '/calendario', label: t.tabs.calendar },
    { name: 'activity', to: '/actividad', label: t.tabs.activity },
    { name: 'profile', to: '/perfil', label: t.tabs.profile },
  ] as const;
  return (
    <View
      style={[
        { backgroundColor: colors.background, borderColor: colors.border },
        side
          ? [styles.side, { width: SIDE + insets.left, paddingLeft: insets.left, paddingTop: insets.top + space.xl }]
          : [styles.bottom, { height: BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom }],
      ]}>
      {side ? (
        <View style={styles.brand}>
          <Logo size={30} />
        </View>
      ) : null}
      {side ? add : null}
      <View accessibilityRole="tablist" accessibilityLabel={t.tabs.menu} style={side ? styles.column : styles.line}>
        {items.map(({ name, to, label }, i) => {
          const on = name === open;
          const dot = name === 'activity' && waiting;
          const color = on ? colors.primary : colors.textMuted;
          return (
            <Fragment key={name}>
              {/* El hueco de «+», que va aparte: no es una pestaña. */}
              {i === 2 && add && !side ? <View style={styles.gap} /> : null}
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                aria-selected={on}
                accessibilityLabel={dot ? t.activity.waiting : label}
                onPress={() => {
                  // Vuelve a la pestaña que ya está debajo en vez de apilar otra igual.
                  if (path !== to) router.dismissTo(to);
                }}
                style={({ pressed }) => [
                  side ? styles.sideItem : styles.item,
                  side && on ? { backgroundColor: colors.primarySoft } : null,
                  pressed ? styles.pressed : null,
                ]}>
                <TabIcon name={name} color={color} on={on} dot={dot} />
                <Text
                  style={[styles.label, { color: on ? colors.text : color }]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.3}>
                  {label}
                </Text>
              </Pressable>
            </Fragment>
          );
        })}
      </View>
      {add && !side ? (
        <View style={styles.center} pointerEvents="box-none">
          {add}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  bottom: { borderTopWidth: 1 },
  // Partes iguales, con «+» en el centro y el mismo ancho máximo que el contenido en tableta.
  line: { flex: 1, flexDirection: 'row', width: '100%', maxWidth: 560, alignSelf: 'center' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  gap: { width: PLUS + space.sm },
  center: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  plus: { width: PLUS, height: PLUS, borderRadius: PLUS / 2, alignItems: 'center', justifyContent: 'center' },
  plusSide: { marginBottom: space.xl },
  resting: { opacity: 0.4 },
  side: { borderRightWidth: 1, alignItems: 'center' },
  brand: { alignItems: 'center', paddingBottom: space.xl },
  column: { gap: space.sm },
  sideItem: {
    width: 76,
    height: 64,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  pressed: { opacity: 0.6 },
  label: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 16 },
});

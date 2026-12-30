import { Image } from 'expo-image';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AnimatedFigure } from '@/features/home/parts';
import { Button, Skeleton, Text, useWide } from '@/components/ui';
import type { BalanceRow } from '@/features/expenses/types';
import { meterOf } from '@/features/ledger/standing';
import { t } from '@/i18n';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { radius, space, touchTarget, useTheme } from '@/theme';

import { HeroMark } from './HeroMark';
import type { Standing } from './words';

/**
 * El momento protagonista de un grupo: quién debe a quién, cuánto y qué se toca ahora. Las barras son las de la
 * «C»: arriba lo que has puesto, abajo lo que te toca. Al saldar miden lo mismo y vuelven a ser el «=».
 */
export function Hero({
  standing: { say, cents, hint },
  row,
  currency,
  cover,
  settle,
  invite,
  first,
  why,
}: {
  standing: Standing;
  row: BalanceRow | undefined;
  currency: string;
  /** Foto de portada: va detrás, teñida de noche para que todo se lea. */
  cover?: string | null;
  settle?: { label: string; onPress: () => void };
  invite?: () => void;
  /** Aún no hay cuentas: lo primero es invitar. */
  first?: boolean;
  /** Abre debajo de dónde sale el saldo. */
  why?: { open: boolean; onPress: () => void };
}) {
  const { colors } = useTheme();
  const { hidden } = useDiscreet();
  const show = useMoney();
  const wide = useWide();
  const screen = useWindowDimensions().width;
  const room = (wide ? 440 : Math.min(screen, 560) - 2 * space.xl) - 2 * space.xl;
  const money = (v: number) => show(v, currency);
  const s = t.home.standing;
  const meter = meterOf(row);
  const most = meter ? Math.max(meter.put, meter.due) : 0;
  const quiet = { bg: colors.hero, fg: colors.onHero, border: colors.onHeroMuted };
  // Blanco: en cielo parecería otra barra del medidor.
  const loud = { bg: colors.onHero, fg: colors.hero };
  const door = why ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={s.why}
      accessibilityState={{ expanded: why.open }}
      aria-expanded={why.open}
      onPress={why.onPress}
      style={({ pressed }) => [meter ? styles.onMark : styles.why, { opacity: pressed ? 0.6 : 1 }]}>
      <Text variant="caption" style={[styles.link, { color: colors.onHero }]}>
        {why.open ? s.whyClose : s.why}
      </Text>
    </Pressable>
  ) : null;
  return (
    <View style={[styles.hero, { backgroundColor: colors.hero }]}>
      {cover ? (
        <View style={styles.back} aria-hidden importantForAccessibility="no-hide-descendants">
          <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.heroVeil }]} />
        </View>
      ) : null}
      {meter ? null : door}
      {cents === null ? (
        <View style={styles.words}>
          <Text
            variant="title"
            accessibilityRole="header"
            style={[{ color: colors.onHero }, why && !meter ? styles.beside : null]}>
            {say}
          </Text>
          {hint ? <Text style={{ color: colors.onHeroMuted }}>{hint}</Text> : null}
        </View>
      ) : (
        <View
          style={styles.words}
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${say} ${hidden ? t.design.hiddenAmount : money(cents)}`}>
          <Text variant="heading" style={[{ color: colors.onHero }, why && !meter ? styles.beside : null]}>
            {say}
          </Text>
          <AnimatedFigure cents={cents} currency={currency} room={room} color={colors.onHero} />
        </View>
      )}

      {meter ? (
        <View>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={[s.meter(money(meter.put), money(meter.due)), row?.settled_cents ? s.settled : null]
              .filter(Boolean)
              .join('. ')}>
            <HeroMark
              width={room}
              ring={cover ? colors.onHero : colors.heroRing}
              // Con los importes ocultos, el largo también hablaría: las dos iguales.
              top={{
                label: s.put,
                amount: money(meter.put),
                long: hidden ? 1 : meter.put / most,
                color: colors.heroBar,
              }}
              bottom={{
                label: s.due,
                amount: money(meter.due),
                long: hidden ? 1 : meter.due / most,
                // En paz, las dos del mismo azul: es el «=» del logo.
                color: cents === null && meter.put === meter.due ? colors.heroBar : colors.balanceLow,
              }}
            />
          </View>
          {/* Las barras también abren el «Por qué»: con esa forma, cualquiera las tocaría. */}
          {why ? (
            <Pressable onPress={why.onPress} focusable={false} aria-hidden style={StyleSheet.absoluteFill} />
          ) : null}
          {door}
        </View>
      ) : null}

      {settle || invite ? (
        <View style={styles.actions}>
          {settle ? <Button {...settle} tint={loud} style={styles.action} /> : null}
          {invite ? (
            <Button label={s.invite} onPress={invite} tint={first ? loud : quiet} style={styles.action} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** El mismo hueco mientras se lee: al llegar los datos, nada salta. */
export function HeroSkeleton() {
  return <Skeleton height={380} round={radius.panel} />;
}

const styles = StyleSheet.create({
  back: { ...StyleSheet.absoluteFill, borderRadius: radius.panel, overflow: 'hidden' },
  hero: { borderRadius: radius.panel, padding: space.xl, gap: space.xl },
  // Arriba a la derecha, a la altura de la frase que explica.
  why: {
    position: 'absolute',
    top: space.lg,
    right: space.sm,
    zIndex: 1,
    minWidth: touchTarget,
    minHeight: touchTarget,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
  },
  // En el hueco que deja la boca del anillo, encima de las barras que explica.
  onMark: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: touchTarget,
    minHeight: touchTarget,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  link: { textDecorationLine: 'underline' },
  beside: { paddingRight: 72 },
  words: { gap: space.xs },
  actions: { flexDirection: 'row', gap: space.md },
  action: { flex: 1, paddingHorizontal: space.md },
});

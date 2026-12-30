import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text, useWide } from '@/components/ui';
import { isoDate } from '@/features/expenses/rules';
import { AnimatedFigure, Faces } from '@/features/home/parts';
import { dayWords, whole } from '@/features/home/words';
import type { GroupState } from '@/features/ledger/useGroupStates';
import { t } from '@/i18n';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { fonts, radius, space, touchTarget, useTheme } from '@/theme';

import { CardMark } from './CardMark';
import { useCover } from './cover';
import { activeMembers, canWrite, myMember } from './rules';
import type { Group } from './types';

/** Lo que toca hacer en un grupo, sin entrar. Primero decidir: hasta entonces el saldo no está completo. */
export function cardAction(
  group: Pick<Group, 'id' | 'kind'>,
  state: GroupState | undefined,
  writer: boolean,
): { label: string; href: Href } | null {
  const c = t.groups.card;
  const { step } = state ?? {};
  if (step?.kind === 'decide') return { label: c.review, href: `/grupos/${group.id}/revisar` as Href };
  if (step?.kind !== 'settle' || !writer) return null;
  return {
    label: group.kind === 'coparentalidad' ? c.calmSettle : c.settle,
    href: { pathname: '/grupos/[id]/liquidar', params: { id: group.id, from: step.from, to: step.to } },
  };
}

/** En qué punto está, en pocas palabras. Entre dos personas o dos casas no se cuenta quién ha pagado. */
export function cardStatus(group: Pick<Group, 'kind'>, state: GroupState | undefined): string[] {
  const c = t.groups.card;
  if (!state) return [];
  if (state.step.kind === 'empty') return [c.none];
  if (state.square) return [c.even];
  const { done, of } = state.paid;
  const count = of > 2 && group.kind !== 'coparentalidad' && state.total > 0 ? c.paid(done, of) : null;
  const now = state.waiting ? c.decide(state.waiting) : state.step.kind === 'waiting' ? c.waiting : null;
  return [now, count].filter((x) => x !== null);
}

const EVEN = { put: 0, due: 0 };

/** Un grupo en la lista: cómo estás, en grande, y lo que toca. Con el fondo más vivo, si te toca a ti. */
export function GroupCard({ group, state, userId }: { group: Group; state?: GroupState; userId?: string }) {
  const show = useMoney();
  const { uri: cover } = useCover(group.id);
  const { hidden } = useDiscreet();
  const { colors } = useTheme();
  const wide = useWide();
  const screen = useWindowDimensions().width;
  const c = t.groups.card;
  const s = t.home.standing;
  const me = myMember(group, userId ?? null);
  const people = activeMembers(group);
  const others = people.filter((m) => m.id !== me?.id && m.role !== 'observer');
  const about = [t.groups.kinds[group.kind], t.groups.members(people.length)].join(' · ');
  const money = (v: number) => show(v, group.currency);
  const net = state?.net ?? 0;
  const name = (id: string) => group.members.find((m) => m.id === id)?.display_name ?? '?';
  const { step } = state ?? {};
  const calm = group.kind === 'coparentalidad';
  // Con una sola persona de por medio se dice su nombre; con varias, el total.
  const one = state?.other ? name(state.other) : null;
  const side =
    net > 0
      ? calm
        ? s.calmToMe
        : one
          ? s.toMe(one)
          : s.toMeMany
      : calm && one
        ? s.calmFromMe(one)
        : one
          ? s.fromMe(one)
          : s.fromMeMany;
  const status = cardStatus(group, state);
  const action = cardAction(group, state, canWrite(me?.role, false));
  const facts = state?.last
    ? [c.total(whole(money(state.total))), c.last(state.last.what, dayWords(state.last.date, isoDate()).toLowerCase())]
    : [];
  const urgent = step?.kind === 'decide' || (step?.kind === 'settle' && step.iPay);
  // Con los importes ocultos, el largo de las barras también hablaría: las dos iguales.
  const lengths = hidden || !state ? EVEN : (state.meter ?? EVEN);
  const d = screen < 360 ? 60 : 76;
  const mark = d * 1.25;
  const room = (wide ? 520 : Math.min(screen, 560) - 2 * space.xl) - 2 * space.lg - mark - space.md;
  return (
    <View style={[styles.card, { backgroundColor: urgent ? colors.tint : colors.primarySoft }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[group.name, about, net ? `${side}: ${money(Math.abs(net))}` : null, ...status, ...facts]
          .filter(Boolean)
          .join('. ')}
        onPress={() => router.push({ pathname: '/grupos/[id]', params: { id: group.id } })}
        style={({ pressed }) => [
          StyleSheet.absoluteFill,
          styles.press,
          pressed ? { backgroundColor: colors.overlay } : null,
        ]}
      />
      {cover ? (
        <View style={styles.through} aria-hidden importantForAccessibility="no-hide-descendants">
          <Image source={{ uri: cover }} style={styles.cover} contentFit="cover" transition={150} />
        </View>
      ) : null}
      <View style={[styles.through, styles.row]} aria-hidden importantForAccessibility="no-hide-descendants">
        <CardMark d={d} width={mark} {...lengths} />
        <View style={styles.flex}>
          <View style={styles.head}>
            <Text style={[styles.name, styles.flex]} numberOfLines={2}>
              {group.name}
            </Text>
            {me ? <Faces names={[t.groups.you, ...others.map((m) => m.display_name)]} size={28} /> : null}
          </View>
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {about}
          </Text>
          {state && net !== 0 ? (
            <View style={styles.sum}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {side}
              </Text>
              <AnimatedFigure cents={Math.abs(net)} currency={group.currency} room={room} max={34} />
            </View>
          ) : null}
        </View>
      </View>
      {status.length || facts.length || action ? (
        <View style={styles.foot}>
          <View style={[styles.flex, styles.through]} aria-hidden importantForAccessibility="no-hide-descendants">
            {/* En qué punto está, como texto: con forma de píldora parecía que se podía tocar. */}
            {status.map((x) => (
              <Text key={x} style={styles.state} numberOfLines={1}>
                {x}
              </Text>
            ))}
            {facts.map((x) => (
              <Text key={x} variant="caption" tone="muted" numberOfLines={1}>
                {x}
              </Text>
            ))}
          </View>
          {action ? <Go {...action} name={group.name} /> : null}
        </View>
      ) : null}
    </View>
  );
}

function Go({ label, href, name }: { label: string; href: Href; name: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.groups.card.action(label, name)}
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.go, { backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 }]}>
      <Text variant="bodyStrong" style={{ color: colors.primary }}>
        {label}
      </Text>
      <Svg width={14} height={14} viewBox="0 0 14 14" aria-hidden>
        <Path
          d="M3 11L11 3M4.5 3H11v6.5"
          stroke={colors.primary}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.panel, padding: space.lg, gap: space.md, overflow: 'hidden' },
  press: { borderRadius: radius.panel },
  // El toque pasa a la tarjeta, que es una sola zona.
  through: { pointerEvents: 'none' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  sum: { marginTop: space.sm },
  flex: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  foot: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, pointerEvents: 'box-none' },
  state: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  // La foto ocupa el ancho de la tarjeta, sin velo: aquí es la protagonista.
  cover: { height: 132, marginTop: -space.lg, marginHorizontal: -space.lg },
  go: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: touchTarget,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
  },
});

import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button, Notice, Text, TextField } from '@/components/ui';
import { t } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useMotionAllowed } from '@/lib/motion';
import { flightSpring, fonts, radius, space, touchTarget, useTheme } from '@/theme';

import { groupErrorMessage, updateGroup } from './api';
import { moveTo } from './order';
import { RemoveGroup } from './RemoveGroup';
import type { Group } from './types';

/** Alto fijo de cada fila: el puesto sale de dividir. Caben las dos flechas, una sobre otra. */
const ROW = 2 * touchTarget + space.lg;

interface Props {
  /** Ya en el orden en que se ven. */
  groups: Group[];
  canRename: (g: Group) => boolean;
  onOrder: (ids: string[]) => void;
  /** Tras guardar un nombre: la lista se vuelve a leer. */
  onRenamed: () => Promise<void>;
  userId: string | null;
  /** Tu saldo en el grupo, si se ha podido leer. */
  net: (g: Group) => number | undefined;
  /** Tras quitarlo de tus grupos. */
  onRemoved: (g: Group) => Promise<void>;
  /** Titular de lo que se está haciendo con un grupo; null, de vuelta en la lista. A medias no se sale sin querer. */
  onEditing: (title: string | null) => void;
}

/**
 * Editar «Tus grupos»: el nombre, quitarlo de tu lista y el orden, por el asa con el dedo, o con las flechas (teclado y lector de pantalla). Mientras se arrastra
 * se mueven los dibujos, no la lista; al soltar se guarda el orden.
 */
export function GroupSorter({ groups, canRename, onOrder, onRenamed, onRemoved, onEditing, userId, net }: Props) {
  const g = t.groups.order;
  const ids = groups.map((x) => x.id);
  const places = useSharedValue(ids);
  const held = useSharedValue<string | null>(null);
  const [editing, setEditing] = useState<{ group: Group; what: 'rename' | 'remove' } | null>(null);
  const joined = ids.join();
  useEffect(() => {
    places.set(joined.split(','));
  }, [joined, places]);

  const edit = (next: typeof editing) => {
    setEditing(next);
    onEditing(next ? (next.what === 'rename' ? g.renameTitle : t.groups.remove.title) : null);
  };
  const put = (id: string, to: number) => {
    const next = moveTo(ids, id, to);
    if (next.join() === joined) return;
    haptic('paso');
    onOrder(next);
    AccessibilityInfo.announceForAccessibility(
      g.placed(groups.find((x) => x.id === id)!.name, next.indexOf(id) + 1, next.length),
    );
  };

  if (editing?.what === 'remove')
    return (
      <RemoveGroup
        group={editing.group}
        userId={userId}
        net={net(editing.group)}
        onCancel={() => edit(null)}
        onRemoved={async () => {
          await onRemoved(editing.group);
          edit(null);
        }}
      />
    );
  if (editing)
    return (
      <Rename
        group={editing.group}
        onCancel={() => edit(null)}
        onSaved={async () => {
          await onRenamed();
          edit(null);
        }}
      />
    );

  return (
    <GestureHandlerRootView style={{ height: groups.length * ROW }}>
      {groups.map((group, i) => (
        <Row
          key={group.id}
          group={group}
          index={i}
          count={groups.length}
          places={places}
          held={held}
          onPut={put}
          onRename={canRename(group) ? () => edit({ group, what: 'rename' }) : undefined}
          onRemove={() => edit({ group, what: 'remove' })}
        />
      ))}
    </GestureHandlerRootView>
  );
}

function Row({
  group,
  index,
  count,
  places,
  held,
  onPut,
  onRename,
  onRemove,
}: {
  group: Group;
  index: number;
  count: number;
  places: SharedValue<string[]>;
  held: SharedValue<string | null>;
  onPut: (id: string, to: number) => void;
  onRename?: () => void;
  onRemove: () => void;
}) {
  const { colors } = useTheme();
  const ok = useMotionAllowed();
  const g = t.groups.order;
  const { id, name } = group;
  const from = useSharedValue(0);
  const y = useSharedValue(index * ROW);

  const pan = usePanGesture({
    onActivate: () => {
      'worklet';
      from.set(places.get().indexOf(id) * ROW);
      y.set(from.get());
      held.set(id);
    },
    onUpdate: (e) => {
      'worklet';
      const top = Math.min((count - 1) * ROW, Math.max(0, from.get() + e.translationY));
      y.set(top);
      const to = Math.round(top / ROW);
      if (to === places.get().indexOf(id)) return;
      places.set(moveTo(places.get(), id, to));
      scheduleOnRN(haptic, 'paso');
    },
    onDeactivate: (e) => {
      'worklet';
      held.set(null);
      // Si el sistema corta el gesto, vuelve a su sitio: nada se guarda sin soltar.
      if (e.canceled) places.set(moveTo(places.get(), id, Math.round(from.get() / ROW)));
      else scheduleOnRN(onPut, id, places.get().indexOf(id));
    },
  });

  const style = useAnimatedStyle(() => {
    const mine = held.get() === id;
    const at = Math.max(0, places.get().indexOf(id)) * ROW;
    return {
      zIndex: mine ? 1 : 0,
      // La que llevas en la mano se despega del papel.
      backgroundColor: mine ? colors.surface : colors.background,
      borderRadius: mine ? radius.md : 0,
      transform: [{ translateY: mine ? y.get() : ok ? withSpring(at, flightSpring) : at }],
    };
  });

  return (
    <Animated.View style={[styles.row, { borderColor: colors.border }, style]}>
      <GestureDetector gesture={pan} touchAction="none">
        {/* Solo para el dedo: quien no arrastra tiene las flechas, y el lector de pantalla no lo lee dos veces. */}
        <View testID={`asa-${id}`} style={styles.grip} aria-hidden importantForAccessibility="no-hide-descendants">
          <Glyph name="grip" color={colors.textMuted} />
        </View>
      </GestureDetector>
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {name}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {t.groups.kinds[group.kind]}
        </Text>
      </View>
      <View>
        {onRename ? <Tool glyph="pencil" label={g.rename(name)} onPress={onRename} /> : null}
        <Tool glyph="trash" label={t.groups.remove.open(name)} onPress={onRemove} />
      </View>
      <View>
        <Tool glyph="up" label={g.up(name)} disabled={index === 0} onPress={() => onPut(id, index - 1)} />
        <Tool glyph="down" label={g.down(name)} disabled={index === count - 1} onPress={() => onPut(id, index + 1)} />
      </View>
    </Animated.View>
  );
}

function Rename({ group, onCancel, onSaved }: { group: Group; onCancel: () => void; onSaved: () => Promise<void> }) {
  const g = t.groups.order;
  const [name, setName] = useState(group.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const next = name.trim();
    if (busy) return;
    if (!next) return setError(t.groups.new.nameRequired);
    if (next === group.name) return onCancel();
    setBusy(true);
    setError(null);
    try {
      await updateGroup(group.id, { name: next });
      await onSaved();
    } catch (e) {
      setError(groupErrorMessage(e));
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <Notice message={error} />
      <TextField
        label={t.groups.new.name}
        hint={g.renameHint}
        value={name}
        onChangeText={setName}
        maxLength={60}
        autoFocus
        selectTextOnFocus
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      <Button label={g.save} loading={busy} onPress={() => void save()} />
      <Button label={g.cancel} variant="ghost" disabled={busy} onPress={onCancel} />
    </View>
  );
}

function Tool({
  glyph,
  label,
  disabled,
  onPress,
}: {
  glyph: GlyphName;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.tool, { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 }]}>
      <Glyph name={glyph} color={colors.primary} />
    </Pressable>
  );
}

type GlyphName = 'grip' | 'pencil' | 'trash' | 'up' | 'down';
const PATHS: Record<Exclude<GlyphName, 'grip'>, string> = {
  pencil: 'M4.5 19.5l.9-4L16 4.9a1.8 1.8 0 0 1 2.5 0l.6.6a1.8 1.8 0 0 1 0 2.5L8.5 18.6zM14 7l3 3',
  trash: 'M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.8 12.2h9.4L17.5 7M10.2 10.8v5M13.8 10.8v5',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
};

/** Mismo trazo que los iconos del kit: 1,6 px, puntas redondeadas. */
function Glyph({ name, color }: { name: GlyphName; color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {name === 'grip' ? (
        [6, 12, 18].flatMap((cy) =>
          [9, 15].map((cx) => <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={1.5} fill={color} />),
        )
      ) : (
        <Path
          d={PATHS[name]}
          stroke={color}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  grip: {
    width: touchTarget,
    height: ROW - space.lg,
    marginLeft: -space.md,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'grab' as 'pointer',
  },
  text: { flex: 1, gap: 2, paddingRight: space.sm },
  name: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  tool: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: { gap: space.lg },
});

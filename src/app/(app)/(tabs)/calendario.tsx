import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { EmptyState } from '@/components/EmptyState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { useWide } from '@/components/ui/Columns';
import { Button, Columns, Notice, Rule, Screen, Section, Skeleton, SkeletonList, Text } from '@/components/ui';
import { addDays, daysFrom, isDay, rangeOf, shift, type View as Vista, VIEWS, within } from '@/features/calendar/dates';
import { DayCell } from '@/features/calendar/DayCell';
import { EventLine } from '@/features/calendar/EventLine';
import {
  applyFilters,
  type CalEvent,
  dayMarks,
  eventsIn,
  type Filters,
  KINDS,
  readFilters,
  sums,
  yearSums,
} from '@/features/calendar/events';
import { FilterPanel } from '@/features/calendar/FilterPanel';
import { Legend } from '@/features/calendar/Legend';
import { calendarHref } from '@/features/calendar/link';
import { type CalendarData, loadCalendar } from '@/features/calendar/load';
import { MonthGrid } from '@/features/calendar/MonthGrid';
import { Swipe } from '@/features/calendar/Swipe';
import { dayFull, dayTitle, periodTitle, say } from '@/features/calendar/words';
import { YearRows } from '@/features/calendar/YearRows';
import { expenseErrorMessage } from '@/features/expenses/api';
import { isoDate } from '@/features/expenses/rules';
import { Segment } from '@/features/home/parts';
import { dayWords, whole } from '@/features/home/words';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useDiscreet, useMoney } from '@/lib/discreet';
import { loadWithCache, peek } from '@/lib/offlineCache';
import { useFocusLoad } from '@/lib/useFocusLoad';
import { fonts, radius, space, touchTarget, useTheme } from '@/theme';

const KEY = 'calendario';
/** Más allá de un año, un recibo fijo es una suposición. */
const AHEAD = 12;

/**
 * Pestaña «Calendario»: todo lo que tiene fecha en tus grupos. El día, la vista y los filtros van en la dirección, así
 * que cualquier fecha se puede enlazar, recargar y volver atrás. Solo lee.
 */
export default function CalendarTab() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { hidden } = useDiscreet();
  const wide = useWide();
  const money = useMoney();
  const p = useLocalSearchParams<{ vista?: string; dia?: string; grupos?: string; tipos?: string }>();
  const [data, setData] = useState<CalendarData | null>(() => peek<CalendarData>(KEY));
  const [since, setSince] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtering, setFiltering] = useState(false);
  const turn = useRef(0);
  const dragging = useRef(false);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    const show = (d: CalendarData, offline: string | null) => {
      if (mine !== turn.current) return;
      setData(d);
      setSince(offline);
    };
    try {
      setError(null);
      const r = await loadWithCache(KEY, loadCalendar, (d) => show(d, null));
      show(r.data, r.offlineSince);
    } catch (e) {
      if (mine === turn.current) setError(expenseErrorMessage(e));
    }
  }, []);
  useFocusLoad(load);

  const c = t.calendar;
  const today = isoDate();
  const view: Vista = VIEWS.find((v) => v === p.vista) ?? 'mes';
  const day = isDay(p.dia) ? p.dia : today;
  const range = useMemo(() => rangeOf(view, day), [view, day]);
  const filters = useMemo(
    () =>
      readFilters(
        p.grupos,
        p.tipos,
        (data?.sources ?? []).map((s) => s.group.id),
      ),
    [p.grupos, p.tipos, data],
  );
  const count = filters.groups.length + filters.kinds.length;
  const sources = useMemo(() => data?.sources ?? [], [data]);
  const events = useMemo(
    () => applyFilters(eventsIn(sources, userId, range, today), filters),
    [sources, userId, range, today, filters],
  );
  const marks = useMemo(() => dayMarks(events), [events]);
  /** El primer día con algo: antes no hay nada que buscar. */
  const first = useMemo(
    () =>
      sources
        .flatMap((s) => [...s.expenses.map((e) => e.spent_at), ...s.settlements.map((x) => x.settled_on)])
        .sort()[0],
    [sources],
  );

  const go = (to: { vista?: Vista; dia?: string }, f: Filters = filters) =>
    router.setParams(calendarHref(to.dia ?? day, to.vista ?? view, f).params);

  /** Lo mismo, desde algo que se toca dentro de lo que se arrastra. */
  const tap = (to: { vista?: Vista; dia?: string }) => {
    if (!dragging.current) go(to);
  };

  const head = (
    <View style={styles.head}>
      <Text variant="label" tone="muted" style={styles.flex}>
        {c.title}
      </Text>
      {sources.length ? <FilterButton count={count} open={filtering} onPress={() => setFiltering((v) => !v)} /> : null}
    </View>
  );

  if (!data)
    return (
      <Screen>
        {head}
        <Notice message={error} />
        {error ? (
          <Button label={t.common.retry} variant="secondary" onPress={() => void load()} />
        ) : (
          <>
            <Skeleton width="60%" height={44} round={12} />
            <Skeleton width="100%" height={300} round={24} />
            <SkeletonList rows={2} />
          </>
        )}
      </Screen>
    );
  if (!sources.length)
    return (
      <Screen>
        {head}
        <EmptyState
          title={c.emptyTitle}
          body={c.emptyBody}
          action={{ label: t.groups.create, onPress: () => router.push('/grupos/nuevo') }}
        />
      </Screen>
    );

  const prevDay = shift(view, day, -1);
  const nextDay = shift(view, day, 1);
  const start = first && first < today ? first.slice(0, 10) : today;
  const onPrev = rangeOf(view, prevDay).to >= start ? () => go({ dia: prevDay }) : undefined;
  const onNext = rangeOf(view, nextDay).from <= shift('mes', today, AHEAD) ? () => go({ dia: nextDay }) : undefined;
  const title = periodTitle(view, day, today);
  const here = within(today, range);
  const bySum = sums(events);
  const [main, ...rest] = bySum;
  const show = (cents: number, currency: string) => whole(money(cents, currency));
  const onlyComing = !!main && !main.total && !!main.coming;
  const line = !main
    ? range.to < today
      ? c.yoursNonePast
      : c.yoursNone
    : onlyComing
      ? c.comingOnly(show(main.coming, main.currency))
      : c.yours(show(main.mine, main.currency));
  const others = rest.filter((s) => s.mine || s.coming);
  const more = [
    main?.coming && !onlyComing ? c.coming(show(main.coming, main.currency)) : null,
    others.length ? c.also(others.map((s) => show(s.mine + s.coming, s.currency)).join(', ')) : null,
  ].filter(Boolean);

  return (
    <Screen wide>
      <Columns
        lead={
          <>
            <OfflineNotice since={since} />
            <Notice message={error} />
            {head}
            {filtering ? (
              <FilterPanel
                places={sources.map(({ group: g }) => ({
                  value: g.id,
                  label: g.archived_at ? c.archived(g.name) : g.name,
                }))}
                kinds={KINDS.slice(0, 4)}
                value={filters}
                onChange={(f) => go({}, f)}
                found={events.length}
                onClose={() => setFiltering(false)}
              />
            ) : null}
            {data.missing ? <Notice tone="info" message={t.home.money.partial} /> : null}
            {sources.some((s) => !s.rules) ? <Notice tone="info" message={c.rulesFailed} /> : null}
            <Segment
              label={c.view}
              options={VIEWS.map((v) => ({ value: v, label: c.views[v] }))}
              value={view}
              onChange={(v) => go({ vista: v })}
            />
            <View style={styles.words}>
              <View style={styles.nav}>
                <Text
                  variant="title"
                  accessibilityRole="header"
                  accessibilityLiveRegion="polite"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={styles.flex}>
                  {title}
                </Text>
                {here ? null : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={c.backToday}
                    onPress={() => go({ dia: today })}
                    style={({ pressed }) => [styles.now, pressed ? styles.pressed : null]}>
                    <Text variant="bodyStrong" tone="primary">
                      {t.home.today}
                    </Text>
                  </Pressable>
                )}
                <Arrow d="M12 4.5L6.5 10l5.5 5.5" label={c.move[view].previous} onPress={onPrev} />
                <Arrow d="M8 4.5l5.5 5.5L8 15.5" label={c.move[view].next} onPress={onNext} />
              </View>
              <Text variant="heading">{line}</Text>
              {more.length ? <Text tone="muted">{more.join('. ')}</Text> : null}
            </View>
            {view === 'mes' ? (
              <>
                <Swipe id={range.from} busyRef={dragging} onPrev={onPrev} onNext={onNext}>
                  <MonthGrid
                    month={range.from}
                    day={day}
                    today={today}
                    marks={marks}
                    hidden={hidden}
                    onDay={(d) => tap({ dia: d })}
                  />
                </Swipe>
                <Legend />
              </>
            ) : wide ? (
              <Legend />
            ) : null}
          </>
        }>
        {view === 'semana' ? (
          <Swipe id={range.from} busyRef={dragging} onPrev={onPrev} onNext={onNext}>
            <Week
              from={range.from}
              today={today}
              events={events}
              marks={marks}
              hidden={hidden}
              onDay={(d) => tap({ vista: 'mes', dia: d })}
            />
          </Swipe>
        ) : view === 'mes' ? (
          <Day
            day={day}
            today={today}
            events={events.filter((e) => e.date === day)}
            filtered={count > 0}
            next={
              events.some((e) => e.date === day)
                ? undefined
                : applyFilters(
                    eventsIn(sources, userId, { from: addDays(day, 1), to: addDays(day, 62) }, today),
                    filters,
                  )[0]
            }
            onDay={(d) => go({ dia: d })}
          />
        ) : (
          <Swipe id={range.from} busyRef={dragging} onPrev={onPrev} onNext={onNext}>
            <YearRows
              months={yearSums(events, day.slice(0, 4), main?.currency ?? 'EUR')}
              today={today}
              hidden={hidden}
              money={(v) => money(v, main?.currency ?? 'EUR')}
              onMonth={(m) => tap({ vista: 'mes', dia: today.startsWith(m.slice(0, 7)) ? today : m })}
            />
          </Swipe>
        )}
      </Columns>
    </Screen>
  );
}

/** Lo de un día. Vacío no es un callejón: lleva a lo siguiente. */
function Day({
  day,
  today,
  events,
  filtered,
  next,
  onDay,
}: {
  day: string;
  today: string;
  events: readonly CalEvent[];
  filtered: boolean;
  next?: CalEvent;
  onDay: (day: string) => void;
}) {
  const c = t.calendar;
  return (
    <Section label={dayTitle(day, today)}>
      {events.map((e) => (
        <EventLine key={e.key} event={e} />
      ))}
      {events.length ? null : (
        <View style={styles.none}>
          <Text tone="muted">{filtered ? c.dayEmptyFiltered : c.dayEmpty}</Text>
          {next ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onDay(next.date)}
              style={({ pressed }) => [styles.link, pressed ? styles.pressed : null]}>
              <Text variant="bodyStrong" tone="primary">
                {c.next(say(next).title, dayWords(next.date, today).toLowerCase())}
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </Section>
  );
}

/** La semana, de arriba abajo: el día a la izquierda y lo suyo al lado. Tocar el día lo abre en su mes. */
function Week({
  from,
  today,
  events,
  marks,
  hidden,
  onDay,
}: {
  from: string;
  today: string;
  events: readonly CalEvent[];
  marks: ReturnType<typeof dayMarks>;
  hidden: boolean;
  onDay: (day: string) => void;
}) {
  return (
    <View>
      <Rule />
      {daysFrom(from, 7).map((d, i) => {
        const own = events.filter((e) => e.date === d);
        return (
          <View key={d}>
            <View style={styles.row}>
              <View style={styles.date}>
                <DayCell
                  day={d}
                  mark={marks.get(d)}
                  today={d === today}
                  on={false}
                  hidden={hidden}
                  letter={t.home.weekdayLetters[i]}
                  label={t.calendar.openDay}
                  onPress={() => onDay(d)}
                />
              </View>
              <View style={styles.flex}>
                {own.length ? (
                  own.map((e, n) => <EventLine key={e.key} event={e} rule={n < own.length - 1} />)
                ) : (
                  <View style={styles.free}>
                    <Text tone="muted" accessibilityLabel={`${dayFull(d)}: ${t.calendar.things(0)}`}>
                      {t.calendar.weekEmpty}
                    </Text>
                  </View>
                )}
              </View>
            </View>
            <Rule />
          </View>
        );
      })}
    </View>
  );
}

function FilterButton({ count, open, onPress }: { count: number; open: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const on = count > 0;
  const ink = on ? colors.onPrimary : colors.text;
  const label = on ? t.calendar.filterOn(count) : t.calendar.filter;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? `${t.calendar.filter}, ${label}` : label}
      accessibilityState={{ expanded: open }}
      aria-expanded={open}
      onPress={onPress}
      style={({ pressed }) => [
        styles.filter,
        { backgroundColor: on ? colors.primary : colors.surface, borderColor: on ? colors.primary : colors.border },
        pressed ? styles.pressed : null,
      ]}>
      <Svg width={18} height={18} viewBox="0 0 18 18">
        <Path d="M2.5 5.5h13M5 9h8M7.2 12.5h3.6" stroke={ink} strokeWidth={1.6} strokeLinecap="round" fill="none" />
      </Svg>
      <Text style={{ fontFamily: fonts.medium, color: ink }}>{label}</Text>
    </Pressable>
  );
}

function Arrow({ d, label, onPress }: { d: string; label: string; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, { opacity: onPress ? (pressed ? 0.6 : 1) : 0.3 }]}>
      <Svg width={20} height={20} viewBox="0 0 20 20">
        <Path d={d} stroke={colors.text} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: touchTarget },
  words: { gap: space.xs },
  nav: { flexDirection: 'row', alignItems: 'center' },
  now: { minHeight: touchTarget, paddingHorizontal: space.md, justifyContent: 'center' },
  arrow: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  filter: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  none: { paddingVertical: space.lg, gap: space.xs },
  link: { minHeight: touchTarget, justifyContent: 'center' },
  row: { flexDirection: 'row', gap: space.md, paddingVertical: space.xs },
  date: { width: 48, paddingTop: space.xs },
  free: { minHeight: 58, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});

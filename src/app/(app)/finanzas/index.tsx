import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { GuestBanner } from '@/components/GuestBanner';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Button, ChipGroup, Notice, Screen, Skeleton, SkeletonList, Text } from '@/components/ui';
import { isoDate } from '@/features/expenses/rules';
import { TabStrip } from '@/features/home/parts';
import { FixedPanel } from '@/features/personal/FixedPanel';
import { GoalsPanel } from '@/features/personal/GoalsPanel';
import { LimitsPanel } from '@/features/personal/LimitsPanel';
import { MonthPanel } from '@/features/personal/MonthPanel';
import { currenciesOf, fixedRows, monthView, yearView } from '@/features/personal/rules';
import { usePersonal } from '@/features/personal/usePersonal';
import { YearPanel } from '@/features/personal/YearPanel';
import { monthOf } from '@/features/planning/rules';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useMoney } from '@/lib/discreet';

/** El valor de `ver` en la dirección: así un enlace del calendario abre la pestaña que toca. */
const TABS = [
  ['mes', 'month'],
  ['fijos', 'fixed'],
  ['limites', 'limits'],
  ['metas', 'goals'],
  ['ano', 'year'],
] as const;
type Tab = (typeof TABS)[number][0];

/** Finanzas personales, dentro de «Yo»: qué entra, qué sale y qué queda. Solo las ve su dueño. */
export default function Finances() {
  const params = useLocalSearchParams<{ ver?: string; mes?: string }>();
  const { session, isGuest } = useAuth();
  const userId = session?.user.id ?? null;
  const money = useMoney();
  const today = isoDate();
  const { data, slices, waiting, partial, since, error, reload } = usePersonal();
  const [month, setMonth] = useState(() =>
    /^\d{4}-(0[1-9]|1[0-2])$/.test(params.mes ?? '') ? `${params.mes}-01` : monthOf(today),
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const tab: Tab = TABS.find(([k]) => k === params.ver)?.[0] ?? 'mes';
  const open = (ver: Tab) => router.setParams({ ver });
  const p = t.personal;
  const bar = <Stack.Screen options={{ title: p.title }} />;

  if (!data || waiting)
    return (
      <Screen title={p.title} pinned>
        {bar}
        <Notice message={error} />
        {error ? (
          <Button label={t.common.retry} variant="secondary" onPress={() => void reload()} />
        ) : (
          <>
            <Skeleton width="85%" height={74} round={12} />
            <SkeletonList rows={4} />
          </>
        )}
      </Screen>
    );

  const currencies = currenciesOf(data, slices);
  const currency = chosen && currencies.includes(chosen) ? chosen : currencies[0];
  const who = { userId, today, currency };
  const viewOf = (m: string) => monthView(data, slices, { ...who, month: m });

  return (
    <Screen
      wide
      title={p.title}
      pinned
      dock={
        isGuest || tab !== 'mes' ? null : (
          <Button label={p.add} onPress={() => router.push(`/finanzas/apunte?divisa=${currency}` as never)} />
        )
      }>
      {bar}
      <GuestBanner />
      <OfflineNotice since={since} />
      <Notice message={error} />
      {partial ? <Notice tone="info" message={p.partial} /> : null}
      <TabStrip tabs={TABS.map(([key, name]) => ({ key, label: p.tabs[name] }))} open={tab} onOpen={open} />
      {currencies.length > 1 ? (
        <ChipGroup
          label={p.currency}
          options={currencies.map((c) => ({ value: c, label: c }))}
          value={currency}
          onChange={setChosen}
        />
      ) : null}
      {tab === 'mes' ? (
        <MonthPanel view={viewOf(month)} month={month} today={today} money={money} onMonth={setMonth} />
      ) : tab === 'fijos' ? (
        <FixedPanel rows={fixedRows(data, slices, who)} currency={currency} today={today} money={money} />
      ) : tab === 'limites' ? (
        <LimitsPanel view={viewOf(monthOf(today))} limits={data.limits} money={money} reload={reload} />
      ) : tab === 'metas' ? (
        <GoalsPanel goals={data.goals} currency={currency} today={today} money={money} reload={reload} />
      ) : (
        <YearPanel
          year={yearView(data, slices, who)}
          currency={currency}
          today={today}
          money={money}
          onMonth={(m) => {
            setMonth(m);
            open('mes');
          }}
        />
      )}
      <Text variant="caption" tone="muted">
        {p.private}
      </Text>
    </Screen>
  );
}

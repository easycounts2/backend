import { Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { LoadState } from '@/components/LoadState';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Button, ChipGroup, Notice, Screen, ScreenSkeleton, Text, useToast } from '@/components/ui';
import { useLedger } from '@/features/expenses/hooks';
import { isoDate } from '@/features/expenses/rules';
import { useGroup } from '@/features/groups/hooks';
import { ShareCard, type ShareCardRef } from '@/features/stats/ShareCard';
import { shareCardAlt, yearCardText } from '@/features/stats/shareCard';
import { shareCardImage } from '@/features/stats/shareImage';
import { shareOrCopy } from '@/features/stats/shareText';
import { yearsOf, yearStats } from '@/features/stats/year';
import { t } from '@/i18n';
import { space, useTheme } from '@/theme';

/**
 * El año del grupo, hecho con lo que ya está apuntado. Sin importes, nombres ni conceptos: se puede enseñar.
 * En coparentalidad no se ofrece ni se compone: unas cuentas de los hijos no son un recuerdo que compartir.
 */
export default function GroupYear() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { data: group, loading, error, reload } = useGroup(id);
  const ledger = useLedger(id);
  const [picked, setPicked] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);
  const cardRef = useRef<ShareCardRef>(null);
  const size = Math.min(useWindowDimensions().width - 2 * space.xl, 400);
  const toast = useToast();

  if (!group) return <LoadState loading={loading} error={error} onRetry={() => void reload()} />;

  const s = t.stats;
  const { expenses, settlements } = ledger.data;
  const years = yearsOf(expenses);
  const year = picked ?? years[0];
  const head = <Stack.Screen options={{ title: s.year.open }} />;

  if (group.kind === 'coparentalidad' || !year) {
    if (group.kind !== 'coparentalidad' && ledger.loading)
      return (
        <Screen>
          {head}
          <ScreenSkeleton circle={size} />
        </Screen>
      );
    return (
      <Screen title={s.year.open}>
        {head}
        <Notice message={ledger.error} />
        {ledger.error ? (
          <Button label={t.common.retry} variant="ghost" onPress={() => void ledger.reload()} />
        ) : (
          <EmptyState title={s.year.open} body={group.kind === 'coparentalidad' ? s.year.notHere : s.year.empty} />
        )}
      </Screen>
    );
  }

  const card = yearCardText(yearStats(expenses, settlements, year, isoDate()));

  async function share(how: 'image' | 'text') {
    setSharing(how === 'image');
    try {
      if (how === 'image') {
        if (!(await shareCardImage(cardRef, card))) toast({ message: s.card.failed });
      } else if ((await shareOrCopy(`${shareCardAlt(card)}. ${card.brand}`)) === 'copied')
        toast({ message: s.card.copied });
    } catch {
      toast({ message: how === 'image' ? s.card.failed : s.card.textFailed });
    } finally {
      setSharing(false);
    }
  }

  return (
    <Screen
      title={s.year.open}
      dock={<Button label={s.card.shareImage} loading={sharing} onPress={() => void share('image')} />}>
      {head}
      <OfflineNotice since={ledger.offlineSince} />
      <Text variant="display" accessibilityRole="header">
        {s.year.title(year)}
      </Text>
      {years.length > 1 ? (
        <ChipGroup
          label={s.year.pick}
          options={years.map((y) => ({ value: String(y), label: String(y) }))}
          value={String(year)}
          onChange={(y) => setPicked(Number(y))}
        />
      ) : null}
      <View style={[styles.edge, { borderColor: colors.border, borderRadius: (22 * size) / 320 }]}>
        <ShareCard ref={cardRef} text={card} size={size - 2} />
      </View>
      <Text variant="caption" tone="muted" style={styles.center}>
        {s.shareHint}
      </Text>
      <Button label={s.card.shareText} variant="ghost" onPress={() => void share('text')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  edge: { alignSelf: 'center', borderWidth: 1, overflow: 'hidden' },
  center: { textAlign: 'center' },
});

import * as Linking from 'expo-linking';
import { router, Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { DuoCircle } from '@/components/brand';
import { Button, ListRow, Screen, Section, Text } from '@/components/ui';
import { useReportChannel } from '@/features/reports/api';
import { t } from '@/i18n';
import { space } from '@/theme';

/** Para quien aparece en un grupo sin tener cuenta: qué se guarda, quién lo ve y cómo pedir que se quite. Pública. */
export default function WithoutAccount() {
  const w = t.withoutAccount;
  const channel = useReportChannel();
  return (
    <Screen
      title={w.title}
      dock={
        channel?.open ? (
          <Button
            label={w.ask}
            onPress={() => router.push({ pathname: '/denunciar', params: { motivo: 'oponerse' } })}
          />
        ) : undefined
      }>
      <Stack.Screen options={{ title: w.title }} />
      <Text variant="display" accessibilityRole="header">
        {w.heading}
      </Text>
      <Text>{w.intro}</Text>
      <DuoCircle
        open={0.4}
        top={{ label: w.circle.other, word: w.circle.writes }}
        outline={w.circle.you}
        bottom={{ label: w.circle.you, word: w.circle.you }}
      />
      {w.sections.map((s) => (
        <Section key={s.title} label={s.title}>
          <View style={styles.lines}>
            {s.lines.map((l) => (
              <Text key={l}>{l}</Text>
            ))}
          </View>
        </Section>
      ))}
      {channel?.open && channel.email ? (
        <Section>
          <ListRow
            label={t.reports.write}
            hint={channel.email}
            onPress={() => void Linking.openURL(`mailto:${channel.email}`)}
          />
        </Section>
      ) : null}
      <Button label={t.legal.privacy} variant="ghost" onPress={() => router.push('/legal/privacidad')} />
    </Screen>
  );
}

const styles = StyleSheet.create({ lines: { gap: space.sm, paddingVertical: space.md } });

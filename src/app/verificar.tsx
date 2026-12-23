import * as DocumentPicker from 'expo-document-picker';
import { Stack } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type HostInstance, Platform, StyleSheet, View } from 'react-native';

import { DuoCircle } from '@/components/brand';
import { Button, Logo, Notice, Screen, Section, Text, TextField } from '@/components/ui';
import { type CurrencyCode, formatCents } from '@/domain';
import { formatDateEs } from '@/features/expenses/rules';
import { sharePdf } from '@/features/expenses/share';
import { buildLegalHtml } from '@/features/legal/report';
import type { LegalContent } from '@/features/legal/types';
import { checkHash, cleanHash, parseReport, type PublicCheck, textHash, verdict } from '@/features/legal/verify';
import { t } from '@/i18n';
import { readText } from '@/lib/readText';
import { space } from '@/theme';

type Result = { check: PublicCheck; hash: string; content: LegalContent | null };

const day = (iso?: string) => (iso ? formatDateEs(iso.slice(0, 10)) : '');

/**
 * Verificador público: un abogado, un mediador o un juzgado comprueba un informe sin cuenta.
 * Con el archivo de datos se comprueba todo, palabra por palabra, y el archivo no sale del dispositivo:
 * aquí se calcula su huella y solo se envía la huella. Con la huella del PDF se comprueba que existe.
 */
export default function Verify() {
  const v = t.verify;
  const [hash, setHash] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const top = useRef<HostInstance>(null);

  const run = useCallback(
    async (h: string, content: LegalContent | null) => {
      setBusy(true);
      setError(null);
      setResult(null);
      try {
        setResult({ check: await checkHash(h), hash: h, content });
      } catch {
        setError(v.offline);
      } finally {
        setBusy(false);
      }
    },
    [v],
  );

  // El enlace del PDF trae la huella puesta.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const h = cleanHash(globalThis.location.hash.slice(1));
    if (!h) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la dirección solo existe en el navegador
    setHash(h);
    void run(h, null);
  }, [run]);

  // Los botones están debajo del círculo: sin subir, en un móvil parece que no ha pasado nada.
  useEffect(() => {
    if (result && Platform.OS === 'web') (top.current as unknown as HTMLElement | null)?.scrollIntoView();
  }, [result]);

  async function pick() {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/plain'],
      copyToCacheDirectory: true,
    });
    const asset = res.canceled ? null : res.assets[0];
    if (!asset) return;
    try {
      const text = await readText(asset.uri);
      const h = await textHash(text);
      setHash(h);
      await run(h, parseReport(text));
    } catch {
      setError(v.unreadable);
    }
  }

  function submit() {
    const h = cleanHash(hash);
    if (!h) {
      setResult(null);
      return setError(v.badHash);
    }
    void run(h, null);
  }

  const kind = result ? verdict(result.check) : null;
  const c = result?.check;
  const ok = kind === 'genuine';

  return (
    <Screen title={v.title}>
      <Stack.Screen options={{ title: v.title }} />
      <View ref={top} collapsable={false}>
        <Logo />
      </View>
      <Text variant="display" accessibilityRole="header">
        {kind ? v.verdicts[kind].title : v.title}
      </Text>

      {/* Arriba lo que traes; abajo lo que consta en easycounts. Encajan solo si son lo mismo. */}
      <DuoCircle
        open={ok ? 0 : kind ? 1 : 0.4}
        outline={kind === 'unknown' ? v.circle.nothing : undefined}
        top={{ label: v.circle.yours, word: result?.content ? v.circle.file : v.circle.hash }}
        bottom={{
          label: v.circle.ours,
          word: kind ? (ok ? v.circle.same : v.circle.different) : v.circle.waiting,
        }}
      />

      <View accessibilityLiveRegion="polite" style={styles.gap}>
        <Text>{kind ? v.verdicts[kind].body : v.intro}</Text>
        <Notice message={error} />
      </View>

      {c?.found ? (
        <Section label={v.facts.section}>
          {[
            [v.facts.created, day(c.created_at)],
            [v.facts.period, v.facts.range(day(c.from), day(c.to))],
            [v.facts.expenses, String(c.expenses)],
            [v.facts.accepted, formatCents(Number(c.accepted_cents), c.currency as CurrencyCode)],
            [v.facts.settlements, String(c.settlements)],
            [v.facts.people, v.facts.peopleOf(c.people ?? 0, c.people_with_account ?? 0)],
            [v.facts.chain, c.chain === null ? v.facts.noChain : c.chain ? v.facts.chainOk : v.facts.chainBad],
          ].map(([label, value]) => (
            <View key={label} style={styles.row}>
              <Text tone="muted" style={styles.flex}>
                {label}
              </Text>
              <Text variant="bodyStrong" style={styles.value}>
                {value}
              </Text>
            </View>
          ))}
          {(c.people_with_account ?? 0) < 2 ? <Notice tone="info" message={v.oneSided} /> : null}
        </Section>
      ) : null}

      {ok && result?.content ? (
        <Button label={v.view} onPress={() => void sharePdf(buildLegalHtml(result.content!, result.hash))} />
      ) : ok ? (
        <Notice tone="info" message={v.onlyHash} />
      ) : null}

      <Section label={v.file.section}>
        <View style={styles.block}>
          <Text tone="muted">{v.file.body}</Text>
          <Button
            label={v.file.pick}
            variant={kind ? 'secondary' : 'primary'}
            loading={busy}
            onPress={() => void pick()}
          />
        </View>
      </Section>
      <Section label={v.hash.section}>
        <View style={styles.block}>
          <Text tone="muted">{v.hash.body}</Text>
          <TextField
            label={v.hash.label}
            value={hash}
            onChangeText={setHash}
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={submit}
          />
          <Button label={v.hash.check} variant="secondary" disabled={busy || !hash.trim()} onPress={submit} />
        </View>
      </Section>

      <Section label={v.limits.section}>
        {v.limits.items.map((line) => (
          <Text key={line} variant="caption" tone="muted" style={styles.limit}>
            {line}
          </Text>
        ))}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  row: { flexDirection: 'row', gap: space.md, paddingVertical: space.sm },
  flex: { flex: 1 },
  value: { flexShrink: 1, textAlign: 'right' },
  block: { gap: space.md, paddingVertical: space.md },
  limit: { paddingVertical: space.xs },
});

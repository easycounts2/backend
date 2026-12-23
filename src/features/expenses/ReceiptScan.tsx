import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Checkbox, ChipGroup, Notice, Spinner, Text } from '@/components/ui';
import { formatCents } from '@/domain';
import { t } from '@/i18n';
import { canUseCamera, pickPhoto } from '@/lib/pickPhoto';
import { space } from '@/theme';

import { readReceiptText } from './ocr';
import { type LineAssignment, type ParsedReceipt, parseReceipt } from './receipt';

export interface ScannedReceipt {
  uri: string;
  mime: string;
  parsed: ParsedReceipt;
}

/** Botón «Leer un recibo»: elige una foto (sin permiso previo) y la lee en el dispositivo. */
export function ReceiptReadButton({ onRead }: { onRead: (scan: ScannedReceipt | null, failed: boolean) => void }) {
  const [reading, setReading] = useState(false);
  const o = t.expenses.form.ocr;

  const [denied, setDenied] = useState(false);

  async function pick(from: 'library' | 'camera') {
    const asset = await pickPhoto(from, { quality: 0.8 });
    setDenied(asset === 'denied');
    if (!asset || asset === 'denied') return;
    setReading(true);
    try {
      const text = await readReceiptText(asset.uri);
      onRead({ ...asset, parsed: parseReceipt(text) }, false);
    } catch {
      onRead({ ...asset, parsed: parseReceipt('') }, true);
    } finally {
      setReading(false);
    }
  }

  if (reading)
    return (
      <View style={styles.reading} accessibilityLiveRegion="polite">
        <Spinner accessibilityLabel={o.reading} />
        <Text variant="caption" tone="muted">
          {o.reading}
        </Text>
      </View>
    );
  return (
    <View style={styles.read}>
      {canUseCamera ? (
        <Button label={t.expenses.receipt.camera} variant="secondary" onPress={() => void pick('camera')} />
      ) : null}
      <Button label={o.read} variant="secondary" onPress={() => void pick('library')} />
      {denied ? <Notice message={t.expenses.receipt.cameraDenied} /> : null}
      <Text variant="caption" tone="muted">
        {o.privacy}
      </Text>
    </View>
  );
}

/** Líneas leídas del tique, con a quién va cada una, y la opción de adjuntar la foto. */
export function ReceiptLines({
  scan,
  members,
  assignment,
  onAssign,
  onApply,
  attach,
  onAttach,
  currency,
}: {
  scan: ScannedReceipt;
  members: { id: string; name: string }[];
  assignment: LineAssignment;
  onAssign: (index: number, memberId: string | null) => void;
  onApply: () => void;
  attach: boolean;
  onAttach: (on: boolean) => void;
  currency: string;
}) {
  const o = t.expenses.form.ocr;
  const options = [{ value: '', label: o.everyone }, ...members.map((m) => ({ value: m.id, label: m.name }))];
  return (
    <Card style={styles.card}>
      {scan.parsed.lines.length > 0 ? (
        <>
          <Text variant="bodyStrong" accessibilityRole="header">
            {o.linesTitle}
          </Text>
          <Text variant="caption" tone="muted">
            {o.linesHint}
          </Text>
          {scan.parsed.lines.map((line, i) => (
            <View key={`${i}-${line.description}`} style={styles.line}>
              <ChipGroup
                label={`${line.description} · ${formatCents(line.amountCents, currency)}`}
                options={options}
                value={assignment[i] ?? ''}
                onChange={(v) => onAssign(i, v === '' ? null : v)}
              />
            </View>
          ))}
          <Button label={o.apply} variant="secondary" onPress={onApply} />
        </>
      ) : null}
      <Checkbox label={o.attach} checked={attach} onChange={onAttach} />
    </Card>
  );
}

const styles = StyleSheet.create({
  read: { gap: space.xs },
  reading: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  card: { gap: space.md },
  line: { gap: space.xs },
});

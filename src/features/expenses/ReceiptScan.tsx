import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BrandIcon } from '@/components/BrandIcon';
import { Button, Checkbox, Notice, Spinner, Text } from '@/components/ui';
import { t } from '@/i18n';
import { canUseCamera, pickPhoto } from '@/lib/pickPhoto';
import { radius, space, touchTarget, useTheme } from '@/theme';

import { ocrAvailable, readReceiptText } from './ocr';
import { type ParsedReceipt, parseReceipt } from './receipt';

export type OnRead = (scan: ScannedReceipt, failed: boolean) => void;

export interface ScannedReceipt {
  uri: string;
  mime: string;
  parsed: ParsedReceipt;
}

/**
 * La foto del tique: se elige sin permiso previo y, si es un gasto nuevo y el dispositivo sabe, se lee en él.
 * Donde no se puede leer, se adjunta igual.
 */
export function useReceiptPhoto(read: boolean) {
  const [scan, setScan] = useState<ScannedReceipt | null>(null);
  const [attach, setAttach] = useState(true);
  const [reading, setReading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [denied, setDenied] = useState(false);
  const reads = read && ocrAvailable();

  async function pick(from: 'library' | 'camera', onRead: OnRead) {
    const asset = await pickPhoto(from, { quality: 0.8 });
    setDenied(asset === 'denied');
    if (!asset || asset === 'denied') return;
    setAsking(false);
    setAttach(true);
    const plain = { ...asset, parsed: parseReceipt('') };
    setScan(plain);
    if (!reads) return;
    setReading(true);
    try {
      const next = { ...asset, parsed: parseReceipt(await readReceiptText(asset.uri)) };
      setScan(next);
      onRead(next, false);
    } catch {
      onRead(plain, true);
    } finally {
      setReading(false);
    }
  }

  return {
    scan,
    attach,
    setAttach,
    reading,
    asking,
    denied,
    reads,
    pick,
    /** En la web, el selector del propio móvil ya ofrece la cámara; en la app se pregunta de dónde. */
    start: (onRead: OnRead) => (canUseCamera ? setAsking((a) => !a) : void pick('library', onRead)),
  };
}

type Photo = ReturnType<typeof useReceiptPhoto>;

/** La cámara junto al concepto: la otra manera de no escribir. */
export function ReceiptButton({ photo, onRead }: { photo: Photo; onRead: OnRead }) {
  const { colors } = useTheme();
  const label = photo.reads ? t.expenses.form.ocr.read : t.expenses.form.photo.add;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: photo.reading, disabled: photo.reading }}
      disabled={photo.reading}
      onPress={() => photo.start(onRead)}
      style={({ pressed }) => [styles.camera, { backgroundColor: colors.primarySoft, opacity: pressed ? 0.7 : 1 }]}>
      <BrandIcon name="camara" color={colors.primary} />
    </Pressable>
  );
}

/** Lo que pasa con la foto: de dónde sale, que se está leyendo, si se adjunta y si trae líneas que repartir. */
export function ReceiptPanel({ photo, onRead, onLines }: { photo: Photo; onRead: OnRead; onLines?: () => void }) {
  const { colors } = useTheme();
  const { scan, reading, asking, denied, attach, setAttach, reads, pick } = photo;
  const o = t.expenses.form.ocr;
  if (!asking && !scan && !denied) return null;
  const lines = scan?.parsed.lines.length ?? 0;
  return (
    <View style={styles.panel}>
      {asking ? (
        <View style={styles.from}>
          <Button
            label={t.expenses.receipt.camera}
            variant="secondary"
            style={styles.flex}
            onPress={() => void pick('camera', onRead)}
          />
          <Button
            label={t.expenses.form.photo.library}
            variant="secondary"
            style={styles.flex}
            onPress={() => void pick('library', onRead)}
          />
        </View>
      ) : null}
      {denied ? <Notice message={t.expenses.receipt.cameraDenied} /> : null}
      {scan ? (
        <View style={styles.row}>
          <Image source={{ uri: scan.uri }} style={[styles.thumb, { borderColor: colors.border }]} contentFit="cover" />
          <View style={styles.flex}>
            {reading ? (
              <View style={styles.reading} accessibilityLiveRegion="polite">
                <Spinner accessibilityLabel={o.reading} />
                <Text variant="caption" tone="muted" style={styles.flex}>
                  {o.reading}
                </Text>
              </View>
            ) : (
              <Checkbox label={o.attach} checked={attach} onChange={setAttach} />
            )}
          </View>
        </View>
      ) : null}
      {lines && onLines && !reading ? (
        <Button label={t.expenses.form.photo.lines(lines)} variant="secondary" onPress={onLines} />
      ) : null}
      {reads ? (
        <Text variant="caption" tone="muted">
          {o.privacy}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  camera: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: { gap: space.md },
  from: { flexDirection: 'row', gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  thumb: { width: 48, height: 64, borderRadius: radius.field / 2, borderWidth: 1 },
  reading: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});

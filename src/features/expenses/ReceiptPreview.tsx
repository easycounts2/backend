import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { ListRow, Skeleton } from '@/components/ui';
import { t } from '@/i18n';
import { useDiscreet } from '@/lib/discreet';
import { radius } from '@/theme';

import { receiptUrl } from './api';

const HEIGHT = 200;

/**
 * La foto del tique, a la vista antes de decidir: es la prueba del gasto. Un PDF, una foto que no llega o los
 * importes ocultos dejan la fila de siempre, que abre el archivo. El enlace es temporal y no se guarda copia.
 */
export function ReceiptPreview({ path, onOpen }: { path: string; onOpen: () => void }) {
  const { hidden } = useDiscreet();
  const [got, setGot] = useState<{ path: string; uri: string | null } | null>(null);
  const photo = !hidden && !/\.pdf$/i.test(path);
  useEffect(() => {
    if (!photo) return;
    let live = true;
    receiptUrl(path).then(
      (uri) => live && setGot({ path, uri }),
      () => live && setGot({ path, uri: null }),
    );
    return () => {
      live = false;
    };
  }, [path, photo]);
  const now = got?.path === path ? got : null;
  if (photo && !now) return <Skeleton height={HEIGHT} round={radius.panel} />;
  if (!photo || !now?.uri) return <ListRow icon="ticket" label={t.expenses.receipt.view} onPress={onOpen} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.expenses.receipt.view}
      onPress={onOpen}
      style={({ pressed }) => [styles.frame, { opacity: pressed ? 0.8 : 1 }]}>
      <Image
        source={{ uri: now.uri }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
        cachePolicy="none"
        onError={() => setGot({ path, uri: null })}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({ frame: { height: HEIGHT, borderRadius: radius.panel, overflow: 'hidden' } });

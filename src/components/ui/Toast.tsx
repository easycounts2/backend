import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { useMotionAllowed } from '@/lib/motion';
import { radius, space, touchTarget, useTheme } from '@/theme';

import { Text } from './Text';

export interface ToastInput {
  message: string;
  /** Acción opcional, normalmente "Deshacer". */
  action?: { label: string; onPress: () => void | Promise<void> };
  /** Milisegundos visible. Con acción, por defecto 6 s para dar tiempo a deshacer. */
  duration?: number;
}

interface ToastState extends ToastInput {
  id: number;
}

const ToastContext = createContext<(toast: ToastInput) => void>(() => {});

/** Muestra un aviso breve abajo. Con acción ("Deshacer"), dura más y se puede pulsar. */
export function useToast() {
  return useContext(ToastContext);
}

/** `lift`: alto de lo que haya fijo abajo, para no taparlo. */
export function ToastProvider({ children, lift = 0 }: { children: React.ReactNode; lift?: number }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const seq = useRef(0);

  const show = useCallback((input: ToastInput) => {
    seq.current += 1;
    setToast({ ...input, id: seq.current });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const ms = toast.duration ?? (toast.action ? 6000 : 3000);
    const id = setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), ms);
    return () => clearTimeout(id);
  }, [toast]);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? <ToastView key={toast.id} toast={toast} lift={lift} onClose={() => setToast(null)} /> : null}
    </ToastContext.Provider>
  );
}

function ToastView({ toast, lift, onClose }: { toast: ToastState; lift: number; onClose: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const ok = useMotionAllowed();
  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: insets.bottom + 88 + lift }]}>
      <Animated.View
        entering={ok ? FadeInDown.duration(220) : undefined}
        exiting={ok ? FadeOutDown.duration(160) : undefined}
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={[styles.toast, { backgroundColor: colors.text }]}>
        <Text style={[styles.msg, { color: colors.background }]}>{toast.message}</Text>
        {toast.action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={toast.action.label}
            hitSlop={8}
            style={styles.action}
            onPress={() => {
              onClose();
              void toast.action?.onPress();
            }}>
            <Text variant="bodyStrong" style={{ color: colors.barSoft }}>
              {toast.action.label}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.common.close}
            hitSlop={8}
            onPress={onClose}
            style={styles.action}>
            <Text variant="bodyStrong" style={{ color: colors.background, opacity: 0.7 }}>
              ×
            </Text>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: space.lg },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    maxWidth: 520,
    width: '100%',
    paddingLeft: space.lg,
    paddingRight: space.sm,
    borderRadius: radius.card,
    minHeight: touchTarget,
  },
  msg: { flex: 1, paddingVertical: space.md },
  action: {
    minHeight: touchTarget,
    minWidth: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
});

import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Logo, Screen, Spinner, Text } from '@/components/ui';
import { preloadFilm } from '@/features/film/source';
import { t } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { completeAuthFromUrl } from '@/lib/authActions';
import { supabase } from '@/lib/supabase';
import { space, useTheme } from '@/theme';

/**
 * Vuelta a la app desde un enlace de email (confirmar cuenta, recuperar contraseña)
 * o desde Apple/Google en web. Cambia el código por una sesión y lleva a donde toca.
 */
export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  const { setPasswordRecovery } = useAuth();
  const { colors } = useTheme();
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    let active = true;
    completeAuthFromUrl(url)
      .then(({ tipo, signedIn, half }) => {
        if (!active) return;
        if (tipo === 'recuperar' && signedIn) {
          setPasswordRecovery(true);
          router.replace('/nueva-contrasena');
        } else if (signedIn) {
          // El enlace del email puede abrirse en otra pestaña o navegador, sin la descarga del registro.
          if (tipo === 'confirmar') preloadFilm();
          router.replace('/');
        } else if (tipo === 'correo') {
          setMessage(half ? t.auth.changeEmail.half : t.auth.changeEmail.done);
        } else {
          setMessage(t.auth.callback.verifiedElsewhere);
        }
      })
      .catch(async (e: { code?: string; message?: string }) => {
        if (!active) return;
        // En web, Supabase ya canjea el código al cargar la página: si hay sesión, todo bien.
        const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
        if (data.session) return router.replace('/');
        // Abrir el enlace en otro dispositivo confirma el email, pero no puede iniciar sesión aquí (PKCE).
        const otherDevice = (e.message ?? '').toLowerCase().includes('code verifier');
        setMessage(otherDevice ? t.auth.callback.verifiedElsewhere : t.auth.callback.failed);
      });
    return () => {
      active = false;
    };
  }, [url, setPasswordRecovery]);

  return (
    <Screen scroll={false}>
      <View style={styles.center}>
        <Logo size={56} />
        {message ? (
          <>
            <Text style={styles.text}>{message}</Text>
            <Button label={t.auth.callback.goToSignIn} onPress={() => router.replace('/acceso')} />
          </>
        ) : (
          <>
            <Spinner color={colors.primary} />
            <Text tone="muted">{t.auth.callback.working}</Text>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg },
  text: { textAlign: 'center' },
});

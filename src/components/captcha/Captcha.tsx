import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { lang } from '@/i18n';
import { env } from '@/lib/env';

import { CAPTCHA_SITE_KEY, type CaptchaProps, TURNSTILE_SCRIPT } from './shared';

/** Turnstile en el móvil: una WebView pequeña con el dominio de la web (Turnstile comprueba el dominio). */
export function Captcha({ onToken, resetKey = 0 }: CaptchaProps) {
  if (!CAPTCHA_SITE_KEY) return null;
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="${TURNSTILE_SCRIPT}" async defer></script></head>
<body style="margin:0;display:flex;justify-content:center">
<div class="cf-turnstile" data-sitekey="${CAPTCHA_SITE_KEY}" data-language="${lang}" data-appearance="interaction-only"
 data-callback="ok" data-expired-callback="ko" data-error-callback="ko"></div>
<script>
function ok(t){window.ReactNativeWebView.postMessage(t)}
function ko(){window.ReactNativeWebView.postMessage('')}
</script></body></html>`;
  return (
    <View style={styles.box}>
      <WebView
        key={resetKey}
        originWhitelist={['*']}
        source={{ html, baseUrl: env.EXPO_PUBLIC_WEB_URL }}
        onMessage={(e) => onToken(e.nativeEvent.data || null)}
        scrollEnabled={false}
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: 70, width: '100%' },
  web: { backgroundColor: 'transparent' },
});

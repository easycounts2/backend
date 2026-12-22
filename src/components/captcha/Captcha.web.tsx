import { useEffect, useRef } from 'react';

import { lang } from '@/i18n';

import { CAPTCHA_SITE_KEY, type CaptchaProps, TURNSTILE_SCRIPT } from './shared';

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | null = null;
function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${TURNSTILE_SCRIPT}?render=explicit`;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
    s.onerror = () => {
      loading = null;
      reject(new Error('turnstile'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Turnstile en la web: casi siempre invisible; solo pide un clic si Cloudflare duda. */
export function Captcha({ onToken, resetKey = 0 }: CaptchaProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!CAPTCHA_SITE_KEY || !ref.current) return;
    let id: string | null = null;
    let alive = true;
    loadTurnstile()
      .then((ts) => {
        if (!alive || !ref.current) return;
        id = ts.render(ref.current, {
          sitekey: CAPTCHA_SITE_KEY,
          language: lang,
          appearance: 'interaction-only',
          callback: (token: string) => onToken(token),
          'expired-callback': () => onToken(null),
          'error-callback': () => onToken(null),
        });
      })
      .catch(() => onToken(null));
    return () => {
      alive = false;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [onToken, resetKey]);
  if (!CAPTCHA_SITE_KEY) return null;
  return <div ref={ref} />;
}

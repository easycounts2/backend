import { Notice } from '@/components/ui';
import { locale, t } from '@/i18n';

/** «Sin conexión: datos de hoy a las 18:32». Solo lectura; lo que apuntes se envía al volver la red. */
export function OfflineNotice({ since }: { since: string | null }) {
  if (!since) return null;
  const d = new Date(since);
  const sameDay = d.toDateString() === new Date().toDateString();
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const when = sameDay ? t.offline.today(time) : t.offline.onDate(d.toLocaleDateString(locale), time);
  return <Notice tone="info" message={t.offline.since(when)} />;
}

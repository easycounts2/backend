import { Redirect, useLocalSearchParams } from 'expo-router';

import { calendarHref } from '@/features/calendar/link';
import { isoDate } from '@/features/expenses/rules';

/** Hay un solo calendario: el del menú, con este grupo ya filtrado. Esta dirección sigue valiendo para enlaces viejos. */
export default function GroupCalendar() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={calendarHref(isoDate(), 'mes', { groups: [id], kinds: ['recibos'] })} />;
}

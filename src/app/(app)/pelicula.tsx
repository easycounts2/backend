import { router } from 'expo-router';
import { View } from 'react-native';

import { Film, greetingName } from '@/features/film';
import { useProfile } from '@/lib/profile';
import { film } from '@/theme';
import { goBackOr } from '@/lib/upFrom';

/** La película, otra vez, desde Perfil. Al terminar vuelve a donde estabas. */
export default function FilmReplay() {
  const { profile } = useProfile();
  return (
    <View style={{ flex: 1, backgroundColor: film.cream }}>
      <Film
        name={greetingName(profile?.display_name)}
        replay
        onDone={() => (router.canGoBack() ? goBackOr('/') : router.replace('/perfil'))}
      />
    </View>
  );
}

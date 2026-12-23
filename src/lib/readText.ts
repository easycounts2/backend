import { File } from 'expo-file-system';
import { Platform } from 'react-native';

/** Texto de un archivo elegido con el selector del sistema. */
export async function readText(uri: string): Promise<string> {
  if (Platform.OS === 'web') return (await fetch(uri)).text();
  return new File(uri).text();
}

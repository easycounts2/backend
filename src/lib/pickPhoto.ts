import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

export interface Picked {
  uri: string;
  mime: string;
}

/** En la web, el selector de fotos del propio móvil ya ofrece la cámara: el botón sobraría. */
export const canUseCamera = Platform.OS !== 'web';

/** `denied`: la persona no deja usar la cámara. */
export async function pickPhoto(
  from: 'library' | 'camera',
  options: Pick<ImagePicker.ImagePickerOptions, 'allowsEditing' | 'aspect' | 'quality'> = {},
): Promise<Picked | 'denied' | null> {
  const all: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.7,
    // iPhone: las HEIC llegan ya en JPEG. En un Android o en un ordenador, muchos no pueden abrir HEIC.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    ...options,
  };
  if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return 'denied';
  // El selector de fotos del sistema no necesita permiso (iOS 11+ y Android): nada de avisos previos.
  const result =
    from === 'camera' ? await ImagePicker.launchCameraAsync(all) : await ImagePicker.launchImageLibraryAsync(all);
  const asset = result.canceled ? null : result.assets?.[0];
  return asset ? { uri: asset.uri, mime: asset.mimeType ?? 'image/jpeg' } : null;
}

/** Una factura en PDF. El servidor las admite igual que las fotos. */
export async function pickPdf(): Promise<Picked | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, mime: 'application/pdf' } : null;
}

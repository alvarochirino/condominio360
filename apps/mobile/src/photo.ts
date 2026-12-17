import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';
import { api } from './api';

export interface LocalPhoto {
  uri: string;
  width: number;
  height: number;
}

/** Lado mayor y calidad con que se sube una foto (fase 9): ~150–300 KB por foto. */
export const PHOTO_MAX_SIDE = 1280;
export const PHOTO_QUALITY = 0.7;

/**
 * Saca una foto con la cámara (o la elige de la galería) y la deja en JPEG de 1280 px de lado mayor.
 * Devuelve null si se canceló. Lanza un error con texto claro si no hay permiso.
 */
export async function takePhoto(source: 'camera' | 'library' = 'camera'): Promise<LocalPhoto | null> {
  if (source === 'camera' && Platform.OS !== 'web') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Necesitamos permiso de cámara pa’ sacar la foto. Activalo en los ajustes del teléfono.');
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  const res = source === 'camera' && Platform.OS !== 'web' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  const a = res.canceled ? null : res.assets[0];
  if (!a) return null;
  const big = Math.max(a.width, a.height);
  const resize = big > PHOTO_MAX_SIDE ? [{ resize: a.width >= a.height ? { width: PHOTO_MAX_SIDE } : { height: PHOTO_MAX_SIDE } }] : [];
  const out = await manipulateAsync(a.uri, resize, { compress: PHOTO_QUALITY, format: SaveFormat.JPEG });
  return { uri: out.uri, width: out.width, height: out.height };
}

/** Sube una foto local al módulo de archivos. */
export async function uploadPhoto(p: LocalPhoto, name = 'foto.jpg') {
  const form = new FormData();
  if (Platform.OS === 'web') form.append('file', await (await fetch(p.uri)).blob(), name);
  else form.append('file', { uri: p.uri, name, type: 'image/jpeg' } as unknown as Blob);
  return api.files.upload(form);
}

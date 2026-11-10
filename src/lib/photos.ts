import { supabase } from './supabase';
import { uuid } from './uuid';

const MAX_SIDE = 1600;
const MAX_BYTES = 5 * 1024 * 1024;

/** Downscale + re-encode as JPEG (also strips EXIF/GPS metadata). */
async function compress(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('invalid_photo');
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    if (blob) return blob;
  } catch {
    /* fall through: upload original (e.g. HEIC on browsers without decoder) */
  }
  return file;
}

export type PhotoKind = 'tasks' | 'issues' | 'training';

/** Uploads into the private bucket under the location folder; returns the storage path. */
export async function uploadPhoto(locationId: string, kind: PhotoKind, file: File): Promise<string> {
  const blob = await compress(file);
  if (blob.size > MAX_BYTES) throw new Error('file_too_large');
  const ext = blob.type === 'image/jpeg' ? 'jpg' : (file.name.split('.').pop() ?? 'jpg').toLowerCase();
  const path = `${locationId}/${kind}/${uuid()}.${ext}`;
  const { error } = await supabase.storage
    .from('photos')
    .upload(path, blob, { contentType: blob.type || file.type, upsert: false });
  if (error) throw error;
  return path;
}

export async function signedPhotoUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('photos').createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

import { supabase } from './supabase';

const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/x-icon': 'ico' };

/** Shrinks large raster images in the browser before upload. */
async function shrink(file: File, max: number): Promise<Blob> {
  if (!/png|jpeg|webp/.test(file.type)) return file;
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('This image file could not be read.'); });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size < 400_000) return file;
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.86));
  return out && out.size < file.size ? out : file;
}

export async function uploadImage(file: File, bucket: 'assets' | 'avatars' = 'assets', folder = 'uploads'): Promise<string> {
  if (!TYPES[file.type] || (bucket === 'avatars' && !/png|jpeg|webp/.test(file.type))) throw new Error('Use a PNG, JPG, WEBP' + (bucket === 'assets' ? ', SVG or ICO' : '') + ' image.');
  if (file.size > 8_000_000) throw new Error('Image is too large (8 MB maximum before compression).');
  if (file.type === 'image/svg+xml') {
    const text = await file.text();
    if (/<script|<foreignObject|\son\w+\s*=|javascript:|<!ENTITY/i.test(text)) throw new Error('This SVG contains scripts or unsafe content.');
  }
  const blob = await shrink(file, bucket === 'avatars' ? 320 : 1600);
  const limit = bucket === 'avatars' ? 1_048_576 : 3_145_728;
  if (blob.size > limit) throw new Error(`Image must be under ${limit / 1_048_576} MB.`);
  const path = `${folder}/${crypto.randomUUID()}.${TYPES[blob.type]}`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

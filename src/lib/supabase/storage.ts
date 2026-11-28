import { supabase } from './client';

const MAX_DIMENSION_DEFAULT = 1400;
const TARGET_QUALITY = 0.82;

/**
 * Compresses & resizes raster images in-browser to WebP (or JPEG fallback)
 * before uploading to Supabase Storage, cutting 2-3MB PNGs down to ~80-200KB.
 */
async function compressImageInBrowser(file: File, maxDimension = MAX_DIMENSION_DEFAULT): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return file;

  const mime = (file.type || '').toLowerCase();
  if (!mime.startsWith('image/') || mime === 'image/svg+xml' || mime === 'image/gif') {
    return file;
  }
  // Skip tiny already-optimized WebP/JPEG files (< 100 KB)
  if ((mime === 'image/webp' || mime === 'image/jpeg') && file.size <= 100 * 1024) {
    return file;
  }

  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('File read failed'));
      reader.readAsDataURL(file);
    });

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Image decode failed'));
      image.src = dataUrl;
    });

    let { width, height } = img;
    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, width, height);

    const tryEncode = (type: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

    let outBlob = await tryEncode('image/webp', TARGET_QUALITY);
    let outMime = 'image/webp';
    let outExt = 'webp';

    if (!outBlob || outBlob.type !== 'image/webp') {
      outBlob = await tryEncode('image/jpeg', TARGET_QUALITY);
      outMime = 'image/jpeg';
      outExt = 'jpg';
    }

    // Keep original if compression did not reduce file size
    if (!outBlob || outBlob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'upload';
    return new File([outBlob], `${baseName}.${outExt}`, {
      type: outMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

export async function uploadImageToSupabase(file: File, folder = 'products'): Promise<string> {
  try {
    const maxDim = folder === 'receipts' || folder === 'qrcodes' || folder === 'categories' ? 1000 : 1400;
    const optimizedFile = await compressImageInBrowser(file, maxDim);

    const fileExt = optimizedFile.name.split('.').pop() || 'webp';
    const fileName = `${folder}/${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;

    // Upload to Supabase Storage bucket 'public-products' with 1-year immutable CDN cache header
    const { error } = await supabase.storage
      .from('public-products')
      .upload(fileName, optimizedFile, {
        cacheControl: '31536000',
        contentType: optimizedFile.type || undefined,
        upsert: true,
      });

    if (error) {
      console.warn('Supabase storage upload fallback to DataURL:', error.message);
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(optimizedFile);
      });
    }

    const { data: publicUrlData } = supabase.storage
      .from('public-products')
      .getPublicUrl(fileName);

    return publicUrlData.publicUrl;
  } catch (err) {
    console.error('File upload error:', err);
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    });
  }
}

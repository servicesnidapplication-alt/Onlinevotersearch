import { safeAvatarUrl } from '../services/accessService';

export function base64ByteLength(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return dataUrl.length;
  const b64 = dataUrl.slice(comma + 1);
  return Math.floor((b64.length * 3) / 4);
}

/**
 * Auto-compress any image file (any MB size) via Canvas into a lightweight JPEG data URL.
 */
export function autoCompressImageFile(
  file: File,
  options?: { maxDim?: number; maxBytes?: number; squareCrop?: boolean },
): Promise<{ dataUrl: string; originalBytes: number; compressedBytes: number }> {
  const maxDim = options?.maxDim ?? 720;
  const maxBytes = options?.maxBytes ?? 68 * 1024;
  const squareCrop = options?.squareCrop ?? false;

  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objUrl);
          reject(new Error('Canvas context unavailable'));
          return;
        }

        const natW = img.naturalWidth;
        const natH = img.naturalHeight;

        const renderPass = (dim: number, quality: number): string => {
          if (squareCrop) {
            canvas.width = dim;
            canvas.height = dim;
            const side = Math.min(natW, natH);
            const sx = (natW - side) / 2;
            const sy = (natH - side) / 2;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, dim, dim);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, sx, sy, side, side, 0, 0, dim, dim);
          } else {
            const scale = Math.min(1, dim / Math.max(natW, natH));
            const w = Math.max(120, Math.round(natW * scale));
            const h = Math.max(120, Math.round(natH * scale));
            canvas.width = w;
            canvas.height = h;
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(0, 0, w, h);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, w, h);
          }
          return canvas.toDataURL('image/jpeg', quality);
        };

        let dim = maxDim;
        let quality = 0.84;
        let best = '';
        for (let step = 0; step < 10; step++) {
          best = renderPass(dim, quality);
          if (base64ByteLength(best) <= maxBytes) break;
          if (quality > 0.36) {
            quality -= 0.1;
          } else {
            dim = Math.max(160, Math.round(dim * 0.8));
            quality = 0.62;
          }
        }

        URL.revokeObjectURL(objUrl);
        const validated = safeAvatarUrl(best);
        if (!validated) {
          reject(new Error('Image validation failed'));
          return;
        }
        resolve({
          dataUrl: validated,
          originalBytes: file.size,
          compressedBytes: base64ByteLength(validated),
        });
      } catch (err) {
        URL.revokeObjectURL(objUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error('ছবিটি পড়া যায়নি'));
    };

    img.src = objUrl;
  });
}

import { imageBytes, MAX_IMAGE_BYTES } from '@core/app/svgedit/fileNotes/storage';

export const fitImage = (width: number, height: number): [number, number] => {
  if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height))) throw new Error('dimensions');

  const scale = Math.min(1, 360 / Math.min(width, height), 640 / Math.max(width, height));

  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
};

export const importImage = async (file: File): Promise<string> => {
  if (!['image/gif', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('format');

  const url = URL.createObjectURL(file);

  try {
    const source = new Image();

    source.src = url;
    await source.decode();

    const canvas = document.createElement('canvas');

    [canvas.width, canvas.height] = fitImage(source.naturalWidth, source.naturalHeight);

    const ctx = canvas.getContext('2d');

    if (!ctx) throw new Error('canvas');

    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let opaque = true;

    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] < 255) {
        opaque = false;
        break;
      }
    }

    // A noisy transparent photo can exceed the byte limit even at 360p.
    let result = canvas.toDataURL(opaque ? 'image/jpeg' : 'image/png', 0.82);

    while (imageBytes(result) > MAX_IMAGE_BYTES) {
      canvas.width = Math.max(1, Math.floor(canvas.width * 0.8));
      canvas.height = Math.max(1, Math.floor(canvas.height * 0.8));
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      result = canvas.toDataURL(opaque ? 'image/jpeg' : 'image/png', 0.82);
    }

    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
};

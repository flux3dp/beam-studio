/** Resize in the browser before reading any RGBA pixels. Only the working copy may be reduced. */
export const filterPreview = async (src: string) => {
  const image = new Image();

  image.src = src;
  await image.decode();

  const { naturalHeight: originalHeight, naturalWidth: originalWidth } = image;
  const scale = Math.min(1, 600 / Math.max(originalHeight, originalWidth));
  const height = Math.max(1, Math.round(originalHeight * scale));
  const width = Math.max(1, Math.round(originalWidth * scale));
  const sizes = { height, originalHeight, originalWidth, width };

  if (scale === 1) return { ...sizes, blobUrl: src };

  const canvas = document.createElement('canvas');

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');

  if (!ctx) throw new Error('Could not create image preview');

  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

  if (!blob) throw new Error('Could not encode image preview');

  return { ...sizes, blobUrl: URL.createObjectURL(blob) };
};

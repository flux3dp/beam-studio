/** Camera preview blobs are owned by the caller. A failed decode must settle the pending UI operation. */
export const loadPreviewImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    if (!url) {
      reject(new Error('Missing camera preview image'));

      return;
    }

    const image = new Image();

    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load camera preview image'));
    image.src = url;
  });

export const previewCanvasBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode camera preview image'));
    });
  });

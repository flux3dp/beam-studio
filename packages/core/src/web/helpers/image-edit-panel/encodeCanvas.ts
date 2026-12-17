import { blobToDataUrl } from '@core/helpers/image/originalColors';
import { tryCanvasGrayscale } from '@core/helpers/swiftray-editor/client';

import calculateBase64 from './calculate-base64';

async function encodeOriginal(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

  return blob?.size ? blobToDataUrl(blob) : canvas.toDataURL('image/png');
}

// Keep the editable PNG as a data URL. The worker reads a snapshot of the
// same pixels while the browser encodes the original, without a PNG decode.
export async function encodeCanvas(canvas: HTMLCanvasElement, shading: boolean, threshold: number, fullColor: boolean) {
  const effectiveThreshold = Number.isFinite(threshold) ? threshold : 128;
  const [original, gray] = await Promise.all([
    encodeOriginal(canvas),
    fullColor ? null : tryCanvasGrayscale(canvas, { shading, threshold: effectiveThreshold }),
  ]);

  if (!original.startsWith('data:image/png;base64,')) throw new Error('Could not encode the edited image');

  if (fullColor) return { display: original, original };

  const display = gray?.size ? await blobToDataUrl(gray) : await calculateBase64(original, shading, effectiveThreshold);

  return { display, original };
}

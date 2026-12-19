import background from '@core/app/actions/beambox/preview-mode-background-drawer';
import { renderChart } from '@core/helpers/gradient-calibration/chart';
import type { Chart, Source } from '@core/helpers/gradient-calibration/model';
import { loadPreviewImage } from '@core/helpers/image/previewImage';

export const hasPreview = () => !background.isClean();

export async function readPhoto(chart: Chart, source: Source, file?: File): Promise<HTMLCanvasElement> {
  if (source === 'demo') return renderChart(chart, true);

  if (source === 'file' && (!file || !['image/jpeg', 'image/png'].includes(file.type))) throw new Error('input');

  const url = file ? URL.createObjectURL(file) : await background.getCameraCanvasUrl();

  try {
    const image = await loadPreviewImage(url);
    let x = 0,
      y = 0,
      width = image.naturalWidth,
      height = image.naturalHeight;

    if (source === 'camera') {
      const { maxX, maxY, minX, minY } = background.getCoordinates();

      x = minX;
      y = minY;
      width = maxX - minX;
      height = maxY - minY;
    }

    if (!(width > 0 && height > 0)) throw new Error('input');

    const ratio = Math.min(1, 8192 / width, 8192 / height, Math.sqrt(16777216 / (width * height)));
    const canvas = document.createElement('canvas');

    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);

    const ctx = canvas.getContext('2d');

    if (!ctx) throw new Error('input');

    ctx.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);

    return canvas;
  } finally {
    if (file) URL.revokeObjectURL(url);
  }
}

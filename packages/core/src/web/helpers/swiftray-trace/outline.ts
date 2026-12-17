import grayScale from '@core/helpers/grayscale';
import PotraceHistogram from '@core/helpers/potrace/types/Histogram';
import utils from '@core/helpers/potrace/utils';

// Use just the numeric constructor of the legacy histogram. No Jimp image or JS tracer is needed.
interface OutlineHistogram {
  autoThreshold: () => null | number;
  data: Uint8Array | Uint16Array | Uint32Array;
  getStats: (start: number, end: number) => { levels: { mean: number }; pixels: number };
  multilevelThresholding: (steps: number) => number[];
}

const Histogram = PotraceHistogram as unknown as new (pixels: number) => OutlineHistogram;

function posterize(histogram: OutlineHistogram): number[] {
  // Posterizer defaults to three automatic black-on-white ranges, capped by its two-stop threshold.
  const steps = Math.min(3, histogram.multilevelThresholding(2)[1] || 128);
  const stops = histogram.multilevelThresholding(steps).reverse();
  const layers: Array<{ opacity: number; threshold: number }> = [];
  let previous = 0;

  for (const [index, threshold] of stops.entries()) {
    const start = (stops[index + 1] ?? -1) + 1;
    const { levels, pixels } = histogram.getStats(start, threshold);

    if (!pixels) continue;

    // Posterizer._calcColorIntensity leaves 10% spacing between successive mean fills.
    const limit = threshold - Math.round((threshold - start) * 0.1);
    const color = index === 0 ? levels.mean : utils.clamp(levels.mean, start, limit);
    const intensity = (255 - color) / 255;
    // _pathTags rounds each opacity before compositing the next layer.
    const relative = previous === 0 || intensity === 1 ? intensity : (previous - intensity) / (previous - 1);
    const opacity = utils.clamp(Number(relative.toFixed(3)), 0, 1);

    previous += (1 - previous) * opacity;

    if (opacity > 0) layers.push({ opacity, threshold });
  }

  // Later layers win ties. Their thresholds are smaller because we paint light to dark.
  return layers.sort((a, b) => b.opacity - a.opacity || a.threshold - b.threshold).map(({ threshold }) => threshold);
}

// Black composited on white has brightness 255 - alpha. Keep the original
// alpha channel so an inclusive upper brightness of 127 selects alpha >= 128.
function opacityMask(data: Uint8ClampedArray): number[] {
  let visible = false;

  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i + 1] = data[i + 2] = 0;

    if (data[i + 3] >= 128) visible = true;
  }

  return visible ? [127] : [];
}

// A transparent interior hole alone would trace the whole image rectangle.
function hasTransparentEdge({ data, height, width }: ImageData): boolean {
  const row = width * 4;
  const lastRow = (height - 1) * row;

  for (let x = 3; x < row; x += 4) {
    if (data[x] < 128 || data[lastRow + x] < 128) return true;
  }

  for (let y = row; y < lastRow; y += row) {
    if (data[y + 3] < 128 || data[y + row - 1] < 128) return true;
  }

  return false;
}

/** Convert the worker's RGBA buffer in place and rank inclusive upper bounds for the first nonempty trace. */
export function prepareOutline(image: ImageData, noBackground: 'alpha' | boolean): number[] {
  const { data } = image;

  // Explicit transparency never falls back to brightness on an opaque bitmap.
  if (noBackground === 'alpha') return hasTransparentEdge(image) ? opacityMask(data) : [];

  // Older documents can carry the cutout flag on a flattened, opaque bitmap.
  if (noBackground) {
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] === 0) return opacityMask(data);
    }
  }

  const source = noBackground ? grayScale(data, { is_shading: false, threshold: 254 }) : data;
  const histogram = new Histogram(data.length / 4);
  let lightest = 0;
  let darkest = 255;

  for (let i = 0; i < source.length; i += 4) {
    // Match Potrace._processLoadedImage: composite on white before rounding Rec.709.
    const alpha = source[i + 3] / 255;
    const gray = utils.luminance(
      255 + (source[i] - 255) * alpha,
      255 + (source[i + 1] - 255) * alpha,
      255 + (source[i + 2] - 255) * alpha,
    );

    histogram.data[gray] += 1;
    lightest = Math.max(lightest, gray);
    darkest = Math.min(darkest, gray);
    data[i] = data[i + 1] = data[i + 2] = gray;
    data[i + 3] = alpha === 0 ? 0 : 255;
  }

  if (darkest === 255) return [];

  if (noBackground) return [histogram.autoThreshold() || 128];

  const thresholds = posterize(histogram);

  // A solid black source has no histogram split, but still has an outer frame.
  return !thresholds.length && lightest <= 128 ? [128] : thresholds;
}

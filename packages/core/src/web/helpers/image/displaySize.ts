const MAX_IMAGE_PIXEL = 1e8;

/** Same sampling bounds for the browser and worker. The SVG frame is independent. */
export function displaySize(width: number, height: number, downsample: boolean, fullResolution = false) {
  if (fullResolution) return { height, width };

  if (downsample) {
    const ratio = Math.min(1, (1.5 * window.innerWidth) / Math.max(width, height));

    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  // A placement in SVG units can be narrower than one raster pixel.
  width = Math.max(1, Math.floor(width));
  height = Math.max(1, Math.floor(height));

  if (width * height > MAX_IMAGE_PIXEL) {
    const ratio = Math.sqrt(MAX_IMAGE_PIXEL / (width * height));

    width = Math.max(1, Math.floor(width * ratio));
    height = Math.max(1, Math.floor(height * ratio));
  }

  return { height, width };
}

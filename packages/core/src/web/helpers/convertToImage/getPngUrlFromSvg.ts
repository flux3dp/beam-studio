const MAX_CANVAS_SIDE = 16384;
const MAX_PIXELS = 4096 ** 2;

// Round only the sampling grid. The output image keeps its fractional SVG
// dimensions, even when a small detail needs a single pixel or a large job
// reaches the canvas budget.
export function rasterSize(width: number, height: number, scale: number) {
  if (![width, height, scale].every((value) => Number.isFinite(value) && value > 0)) {
    throw new RangeError('Invalid SVG raster dimensions');
  }

  const density = Math.min(scale, MAX_CANVAS_SIDE / Math.max(width, height), Math.sqrt(MAX_PIXELS / (width * height)));
  const pixelWidth = Math.max(1, Math.round(width * density));

  return {
    height: Math.min(Math.floor(MAX_PIXELS / pixelWidth), Math.max(1, Math.round(height * density))),
    width: pixelWidth,
  };
}

export const getPngUrlFromSvg = async (
  svgElement: SVGSVGElement,
  { monochrome = false, scale = 1 }: { monochrome?: boolean; scale?: number } = {},
): Promise<string> => {
  const { height, width } = rasterSize(
    Number(svgElement.getAttribute('width')),
    Number(svgElement.getAttribute('height')),
    scale,
  );
  const image = new Image();
  const canvas = document.createElement('canvas');
  const svg = new XMLSerializer().serializeToString(svgElement);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));

  canvas.width = width;
  canvas.height = height;

  try {
    const ctx = canvas.getContext('2d');

    if (!ctx) throw new Error('Failed to get 2D context from canvas.');

    image.src = url;
    await image.decode();
    ctx.drawImage(image, 0, 0, width, height);

    // Tint the composited alpha once. Replacing individual fills and strokes
    // would also repaint masks, add outlines and change transparent areas.
    if (monochrome) {
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = 'black';
      ctx.fillRect(0, 0, width, height);
    }

    const png = canvas.toDataURL('image/png');

    if (!png.startsWith('data:image/png')) throw new Error('Failed to encode SVG raster');

    return png;
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
};

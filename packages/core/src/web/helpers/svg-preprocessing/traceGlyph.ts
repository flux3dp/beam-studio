import Potrace from '@core/helpers/potrace/Potrace';

// Potrace's image adapter only reads the RGBA bitmap through scan. Feeding it this in-memory
// surface keeps both the image loader and the editor's Jimp global out of SVG import.
interface ImageBuffer {
  bitmap: ImageData;
  scan: (x: number, y: number, w: number, h: number, visit: (x: number, y: number, index: number) => void) => void;
}

const Tracer = Potrace as unknown as new (options: Record<string, boolean | number>) => {
  _processLoadedImage: (image: ImageBuffer) => void;
  getPathTag: () => string;
};

export function traceGlyph(bitmap: ImageData): string {
  const tracer = new Tracer({ addZ: true, optTolerance: 0.24, threshold: 127, turdSize: 0 });

  tracer._processLoadedImage({
    bitmap,
    scan(x, y, w, h, visit) {
      for (let row = y; row < y + h; row++) {
        for (let column = x; column < x + w; column++) visit(column, row, 4 * (row * bitmap.width + column));
      }
    },
  });

  const d = tracer.getPathTag().match(/\bd="([^"]+)"/)?.[1];

  if (!d || !d.includes('z')) throw new Error('text-outline');

  return d;
}

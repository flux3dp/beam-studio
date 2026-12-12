import { SVGPathData } from 'svg-pathdata';

import { createGlyphWorker } from './createGlyphWorker';
import type { PlacedGlyph } from './text';

// One request at a time. The surrounding document owns and disposes the worker.
async function trace(worker: Worker, bitmap: ImageData): Promise<string> {
  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error('text-outline'));

      timeout = setTimeout(fail, 10000);
      worker.onmessage = ({ data }: MessageEvent<{ d?: string }>) => (data?.d ? resolve(data.d) : fail());
      worker.onmessageerror = fail;
      worker.onerror = (event) => {
        event.preventDefault();
        fail();
      };
      worker.postMessage(bitmap, [bitmap.data.buffer]);
    });
  } finally {
    clearTimeout(timeout);
    worker.onmessage = null;
    worker.onmessageerror = null;
    worker.onerror = null;
  }
}

const em = 224;
const margin = 12;
const generic = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i;

function fontStack(families: string) {
  // SVG's initial face follows the browser's standard font for the current language.
  if (!families) return '-webkit-standard';

  const names = families.split(',').map((name) => name.trim().replace(/^["']|["']$/g, ''));

  if (names.length > 8) throw new Error('text-font');

  // A canvas in the renderer can also see web fonts registered by the host document. Do
  // not trigger loading a matching @font-face. An ordinary local family needs no permission.
  const registered = new Set(
    Array.from(document.fonts ?? [], (face) => face.family.replace(/^["']|["']$/g, '').toLowerCase()),
  );

  return names
    .map((name) => {
      if (generic.test(name)) return name;

      if (!/^[\p{L}\p{N}_. -]{1,96}$/u.test(name) || registered.has(name.toLowerCase())) throw new Error('text-font');

      return `"${name}"`;
    })
    .join(',');
}

interface Mask {
  image: ImageData;
  x: number;
  y: number;
}

// System fonts can have optical spacing. Measure at the author's size, then increase
// the drawing resolution independently so tracing does not change the advance.
function raster(context: OffscreenCanvasRenderingContext2D, value: string, size: number): Mask {
  const zoom = em / size;
  const metrics = context.measureText(value);
  const x = Math.ceil(metrics.actualBoundingBoxLeft * zoom) + margin;
  const y = Math.ceil(metrics.actualBoundingBoxAscent * zoom) + margin;
  const width = x + Math.ceil(metrics.actualBoundingBoxRight * zoom) + margin;
  const height = y + Math.ceil(metrics.actualBoundingBoxDescent * zoom) + margin;

  if (!(width > 0 && height > 0 && width <= context.canvas.width && height <= context.canvas.height)) {
    throw new Error('text-glyph');
  }

  context.clearRect(0, 0, width, height);
  context.setTransform(zoom, 0, 0, zoom, x, y);
  context.fillText(value, 0, 0);
  context.resetTransform();

  return { image: context.getImageData(0, 0, width, height), x, y };
}

function checkInk(mask: Mask, missing: Mask) {
  const { data, height, width } = mask.image;
  let empty = true;
  let same = width === missing.image.width && height === missing.image.height;

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];

    if (!alpha) continue;

    const pixel = i / 4;

    if (pixel < width || pixel >= (height - 1) * width || pixel % width === 0 || pixel % width === width - 1) {
      throw new Error('text-glyph-clipped');
    }

    if (data[i] || data[i + 1] || data[i + 2]) throw new Error('text-color-glyph');

    if (alpha > 127) empty = false;
  }

  if (same) same = data.every((n, i) => n === missing.image.data[i]);

  if (empty || same) throw new Error('text-glyph');
}

interface Outline {
  d: string;
  x: number;
  y: number;
}

// This instance lives only for the current detached document. It contains no font bytes.
export function createLocalGlyphs() {
  const context = new OffscreenCanvas(em * 2, em * 2).getContext('2d', { willReadFrequently: true });

  if (!context) throw new Error('text-font');

  const outlines = new Map<string, Outline>();
  const missingMasks = new Map<string, Mask>();
  let remaining = 12_000_000;
  let deadline = performance.now() + 6;

  let worker: undefined | Worker;

  const render = async (
    families: string,
    weight: number,
    italic: boolean,
    size: number,
    value: string,
  ): Promise<PlacedGlyph[]> => {
    // Character-wise placement is safe for these simple runs only. Shaping, joining,
    // variation selectors and combining sequences need the original face or compatibility.
    if (
      !/^[\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{P}0-9\x20-\x7E\u00A0\u3000]+$/u.test(
        value,
      )
    ) {
      throw new Error('text-layout');
    }

    const stack = fontStack(families);
    const format = `${italic ? 'italic' : 'normal'} ${weight}`;
    const font = `${format} ${size}px ${stack}`;

    context.font = font;
    context.direction = 'ltr';

    let missing = missingMasks.get(font);

    if (!missing) {
      if (missingMasks.size >= 16) throw new Error('text-limit');

      // U+10FFFF is a noncharacter. Compare actual pixels with the browser's missing-glyph
      // shape, since width alone also matches many valid full-width characters.
      missing = raster(context, '\u{10FFFF}', size);
      missingMasks.set(font, missing);
    }

    const scale = size / em;
    const glyphs: PlacedGlyph[] = [];
    const letters = Array.from(value);

    for (const [i, letter] of letters.entries()) {
      if (performance.now() >= deadline) {
        await new Promise((resume) => setTimeout(resume, 0));
        deadline = performance.now() + 6;
      }

      const next = letters[i + 1] ?? '';
      const advance = context.measureText(letter + next).width - context.measureText(next).width;

      if (!Number.isFinite(advance) || advance <= 0) throw new Error('text-glyph');

      if (/^\s$/u.test(letter)) {
        glyphs.push({ advance, draw: () => '' });
        continue;
      }

      const key = font + '\n' + letter;
      let cached = outlines.get(key);

      if (!cached) {
        const mask = raster(context, letter, size);

        remaining -= mask.image.width * mask.image.height;

        if (remaining < 0 || outlines.size >= 256) throw new Error('text-limit');

        checkInk(mask, missing);
        worker ??= createGlyphWorker();
        cached = { d: await trace(worker, mask.image), x: mask.x, y: mask.y };
        outlines.set(key, cached);
      }

      const { d, x, y } = cached;

      glyphs.push({
        advance,
        draw(originX, originY, angle, dx, dy) {
          return new SVGPathData(d)
            .translate(-x, -y)
            .scale(scale)
            .translate(dx, dy)
            .rotate(angle)
            .translate(originX, originY)
            .round(100000)
            .encode();
        },
      });
    }

    return glyphs;
  };

  return { dispose: () => worker?.terminate(), render };
}

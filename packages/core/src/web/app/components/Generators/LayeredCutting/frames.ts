import { SVGPathData as SVG } from 'svg-pathdata';

import type { Settings } from './build';
import type { Raster } from './contours';
import { type Outline, sampleOutline } from './outline';

export type Frame = 'bear' | 'custom' | 'eagle' | 'rectangle' | 'rounded';

const width = 240;
const height = 160;

// A hooked bill above the shoulders, paired flight feathers and a fanned tail.
// Leave the feathers broad enough to cut as part of a single silhouette.
const eagle = `M102 32
  Q106 27 104 26 Q108 22 107 16 L104 17 C110 10 109 3 119 1 C127 -1 132 2 135 6
  C143 6 148 11 145 19 Q143 14 137 16 Q135 20 129 21 Q129 27 138 32
  C148 20 158 19 176 17 C199 14 218 8 234 1 Q236 0 237 0
  C242 0 232 16 213 26 Q225 25 236 20 Q240 18 240 21
  C240 26 226 40 209 45 Q220 45 232 41 C241 38 228 57 201 64
  Q211 65 222 62 C231 60 216 76 190 81
  Q200 83 207 82 C214 82 201 95 175 96
  Q184 100 189 100 C192 104 175 110 157 106
  Q156 112 143 114 L136 124 L155 146 Q158 150 152 151
  L144 152 Q143 157 134 157 L127 157 Q125 160 120 160
  Q115 160 113 157 L106 157 Q97 157 96 152 L88 151 Q82 150 85 146
  L104 124 L97 114 Q84 112 83 106
  C65 110 48 104 51 100 Q56 100 65 96
  C39 95 26 82 33 82 Q40 83 50 81
  C24 76 9 60 18 62 Q29 65 39 64
  C12 57 -1 38 8 41 Q20 45 31 45
  C14 40 0 26 0 21 Q0 18 4 20 Q15 25 27 26
  C8 16 -2 0 3 0 Q4 0 6 1 C22 8 41 14 64 17 C82 19 92 20 102 32Z`;

// Walking grizzly with a raised shoulder, round ears and a low, blunt muzzle.
const bear = `M0 69
  C0 39 14 14 43 10 C65 7 77 16 99 9 C111 5 121 0 135 0
  C159 0 165 12 179 18 C176 4 192 4 195 18 Q201 18 205 21
  C212 14 219 21 215 29 Q220 33 222 41 L237 46
  Q240 47 240 50 Q240 58 231 62 L224 62 L231 65 Q228 71 222 71
  Q207 68 200 74 L199 71 L191 81 L190 76 Q184 85 180 100
  C178 116 183 131 191 144 Q204 146 204 154 Q204 158 199 158
  L175 158 Q166 156 164 148 Q148 129 147 111
  Q136 125 132 140 C140 142 144 147 142 151 L118 151
  Q110 148 113 139 L118 107 Q96 114 72 104
  Q73 119 79 138 Q91 141 90 149 Q89 152 84 152 L62 152
  Q54 150 52 141 L41 119 Q29 130 29 145 C41 147 45 153 43 158
  Q41 160 36 160 L11 160 Q4 160 5 151 L9 119
  C12 106 0 91 0 69Z`;

export const animalFrame = (frame: Frame) => frame === 'eagle' || frame === 'bear';
export const silhouetteFrame = (frame: Frame) => animalFrame(frame) || frame === 'custom';

/** The picker and every sheet use the same outline, in the caller's units. */
export function framePath(frame: Frame, w = width, h = height, radius = 42, outline?: null | Outline): string {
  if (frame === 'custom') {
    if (!outline) return '';

    const scale = Math.min(w / outline.width, h / outline.height);

    return new SVG(outline.d)
      .scale(scale)
      .translate((w - outline.width * scale) / 2, (h - outline.height * scale) / 2)
      .round(1e8)
      .encode()
      .replace(/z$/, 'Z');
  }

  if (animalFrame(frame)) {
    return new SVG(frame === 'bear' ? bear : eagle)
      .scale(w / width, h / height)
      .round(1000)
      .encode()
      .replace(/z$/, 'Z');
  }

  const r = frame === 'rounded' ? Math.max(0, Math.min(radius, w / 2, h / 2)) : 0;

  if (!r) return `M0 0H${w}V${h}H0Z`;

  const arc = `A${r} ${r} 0 0 1 `;
  // A fully rounded side is two contiguous quadrants, with no zero-length line.
  const across = (x: number) => (w > 2 * r ? `H${x}` : '');
  const down = (y: number) => (h > 2 * r ? `V${y}` : '');

  return (
    `M${r} 0${across(w - r)}${arc}${w} ${r}${down(h - r)}${arc}${w - r} ${h}` +
    `${across(r)}${arc}0 ${h - r}${down(r)}${arc}${r} 0Z`
  );
}

// Distances are in artwork pixels. Cache the two immutable distance fields so
// changing the border, size or number of sheets never has to resample a curve.
const distances = new Map<Frame, Float32Array>();

function animalDistances(frame: Frame) {
  const cached = distances.get(frame);

  if (cached) return cached;

  const path = new SVG(framePath(frame)).normalizeHVZ().qtToC();
  const points: Array<{ x: number; y: number }> = [];

  for (const c of path.commands) {
    if (c.type === SVG.MOVE_TO || c.type === SVG.LINE_TO) points.push({ x: c.x, y: c.y });

    if (c.type !== SVG.CURVE_TO) continue;

    const p = points[points.length - 1];

    for (let j = 1; j <= 16; j++) {
      const t = j / 16;
      const s = 1 - t;
      const at = (a: number, b: number, u: number, v: number) =>
        a * s ** 3 + 3 * b * t * s ** 2 + 3 * u * t ** 2 * s + v * t ** 3;

      points.push({ x: at(p.x, c.x1, c.x2, c.x), y: at(p.y, c.y1, c.y2, c.y) });
    }
  }

  const field = measure(points, width, height);

  distances.set(frame, field);

  return field;
}

// Only points close enough to the inset can affect the cut. Limit each
// segment's distance calculation to that band, even on a detailed drawing.
function measure(points: Array<{ x: number; y: number }>, width: number, height: number, limit = width) {
  const field = new Float32Array(width * height).fill(limit ** 2);
  const inside = new Uint8Array(field.length);

  for (let j = 0; j < points.length; j++) {
    const a = points[(j || points.length) - 1];
    const b = points[j];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;

    if (!length) continue;

    const top = Math.max(0, Math.floor(Math.min(a.y, b.y) - limit));
    const bottom = Math.min(height, Math.ceil(Math.max(a.y, b.y) + limit));
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x) - limit));
    const right = Math.min(width, Math.ceil(Math.max(a.x, b.x) + limit));

    for (let y = top; y < bottom; y++) {
      const v = y + 0.5 - a.y;

      if (a.y > y + 0.5 !== b.y > y + 0.5) {
        const end = Math.min(width, a.x + (v * dx) / dy);

        for (let x = 0; x + 0.5 < end; x++) inside[y * width + x] ^= 1;
      }

      for (let x = left; x < right; x++) {
        const u = x + 0.5 - a.x;
        const k = y * width + x;
        const t = (u * dx + v * dy) / length;
        const f = t < 0 ? 0 : t > 1 ? 1 : t;
        const squared = (u - f * dx) ** 2 + (v - f * dy) ** 2;

        if (squared < field[k]) field[k] = squared;
      }
    }
  }

  for (let i = 0; i < field.length; i++) field[i] = inside[i] ? Math.sqrt(field[i]) : 0;

  return field;
}

// A square poster fills the broadest part of each animal. Position its
// horizon independently of the authored 3:2 example scenes.
const subjects = {
  bear: { cx: 96, cy: 59, poster: 158, posterY: 64, span: 133 },
  eagle: { cx: 118, cy: 76, poster: 156, posterY: 71, span: 118 },
};

interface Plane {
  field?: Uint8Array;
  pixels: Uint8Array;
}

interface Placement {
  cx: number;
  cy: number;
  height: number;
  scale: number;
  width: number;
}

// Fit a tall, dark landmark such as a lighthouse inside a curved opening.
// Only adjust the initial crop. Every sheet and subsequent manual adjustment
// must use the same origin and scale, even when thresholds change.
function fitPoster(source: Raster, opening: Uint8Array, placement: Placement): Placement {
  if (!source.poster || !opening.length) return placement;

  const { height: h, pixels, width: w } = source;
  const { cx, cy, height, scale, width } = placement;
  const skyline: Array<{ x: number; y: number }> = [];

  for (let x = Math.ceil(w * 0.2); x < w * 0.8; x++) {
    for (let y = 1; y < h * 0.36; y++) {
      const i = y * w + x;

      if (pixels[i] < 100 && pixels[i + w] < 100 && pixels[i + 1] < 100) {
        skyline.push({ x: x - w / 2, y: y - h / 2 });
        break;
      }
    }
  }

  if (skyline.length < w * 0.015 || skyline.length > w * 0.42) return placement;

  let best = placement;
  let cost = Infinity;
  const margin = Math.ceil(height * 0.026);

  for (const shrink of [0, 0.06, 0.12, 0.18]) {
    for (const shift of [0, 0.025, 0.05, 0.075]) {
      const size = scale * (1 - shrink);
      const center = cy + height * shift;
      let clipped = 0;

      for (const { x, y } of skyline) {
        const column = Math.floor(cx + x * size);
        const row = Math.floor(center + y * size) - margin;

        if (column < 0 || column >= width || row < 0 || opening[row * width + column] < 128) clipped++;
      }

      const score = clipped / skyline.length + shrink * 0.2 + shift * 0.5;

      if (score === 0) return placement;

      if (score < cost) {
        cost = score;
        best = { ...placement, cy: center, scale: size };
      }
    }
  }

  return best;
}

function placeArtwork(placement: Placement, source: Raster, plane: Plane, settings: Settings): Plane & Raster {
  const { height: h, width: w } = source;
  const { height, width } = placement;
  const { panX, panY, zoom } = settings;
  const cx = placement.cx + (panX * width) / 100;
  const cy = placement.cy + (panY * height) / 100;
  const scale = (placement.scale * zoom) / 100;
  const tone = (i: number) => {
    const value = plane.field?.[i];

    return value !== undefined && value < 128 === !!plane.pixels[i] ? value : plane.pixels[i] ? 0 : 255;
  };
  const field = new Uint8Array(width * height);
  // Keep the central motif proportional. If an animal's extremities extend
  // beyond a square poster, taper the outer bands instead of copying a
  // single edge column all the way to the tip of the wing or muzzle.
  const columns = Float64Array.from({ length: width }, (_, x) => {
    const offset = x + 0.5 - cx;
    const span = offset < 0 ? cx : width - cx;
    const half = (scale * w) / 2;
    const inner = half * 0.6;
    const distance = Math.abs(offset);
    let u = offset;

    if (animalFrame(settings.frame) && source.adaptive && w === h && span > half && distance > inner) {
      const t = (distance - inner) / (span - inner);
      const k = (half - inner) / (span - inner);

      u = Math.sign(offset) * (inner + ((half - inner) * t) / (k + (1 - k) * t));
    }

    return Math.max(0, Math.min(w - 1, u / scale + (w - 1) / 2));
  });

  for (let y = 0; y < height; y++) {
    const v = Math.max(0, Math.min(h - 1, (y + 0.5 - cy) / scale + (h - 1) / 2));
    const row = Math.floor(v);
    const dy = v - row;

    for (let x = 0; x < width; x++) {
      const u = columns[x];
      const column = Math.floor(u);
      const dx = u - column;
      const sample = (i: number) => (1 - dx) * tone(i) + dx * tone(column < w - 1 ? i + 1 : i);
      const top = sample(row * w + column);
      const bottom = row < h - 1 ? sample((row + 1) * w + column) : top;

      field[y * width + x] = Math.round(top * (1 - dy) + bottom * dy);
    }
  }

  return { field, height, pixels: field.map((v) => Number(v < 128)), width };
}

// Coverage of the opening. The small inset accounts for half-cell interpolation
// at the boundary when the aperture is traced back into quadratic curves.
const coverage = (distance: number) => Math.max(0, Math.min(255, Math.round(127.5 + 255 * (distance - 0.3))));

export function frameLayout(source: Raster, settings: Settings) {
  const { frame, outline, radius, rim, width: widthMm } = settings;
  const { height: h, width: w } = source;

  if (frame === 'custom' && outline) {
    const grid = sampleOutline(outline);
    const scale = widthMm / grid.width;
    const heightMm = (widthMm * outline.height) / outline.width;
    const placement = {
      cx: grid.width / 2,
      cy: grid.height / 2,
      height: Math.ceil(grid.height),
      scale: Math.max(grid.width / w, grid.height / h),
      width: Math.ceil(grid.width),
    };
    // A narrow diagonal can have a large bounding box. Check the minimum
    // aperture against the largest usable inscribed circle as well.
    const minimum = Math.max(6, settings.discard ? 0 : settings.bridge * 1.5);
    const limit = (rim + minimum) / scale;
    const field =
      2 * limit <= Math.min(grid.width, grid.height) + 1e-6
        ? measure(grid.points, placement.width, placement.height, limit + 1)
        : new Float32Array(0);
    const opening = field.some((d) => d >= limit - 0.5)
      ? Uint8Array.from(field, (d) => coverage(d - rim / scale - 0.25))
      : new Uint8Array(0);

    const crop = fitPoster(source, opening, placement);

    return {
      edge: 0,
      heightMm,
      offset: 0,
      opening,
      place: (plane: Plane) => placeArtwork(crop, source, plane, settings),
      scale,
    };
  }

  if (animalFrame(frame)) {
    const scale = widthMm / width;
    const subject = subjects[frame];
    const weight = Math.max(0, Math.min(1, (3 * h) / w - 2));
    const placement = {
      cx: subject.cx,
      cy: subject.cy + weight * (subject.posterY - subject.cy),
      height,
      scale: (subject.span + weight * (subject.poster - subject.span)) / Math.max(w, h),
      width,
    };

    const opening = Uint8Array.from(animalDistances(frame), (d) => coverage(d - rim / scale));
    const crop = fitPoster(source, opening, placement);

    return {
      edge: 0,
      heightMm: height * scale,
      offset: 0,
      opening,
      place: (plane: Plane) => placeArtwork(crop, source, plane, settings),
      scale,
    };
  }

  const scale = (widthMm - 2 * rim) / w;
  const heightMm = h * scale + 2 * rim;
  const corner = frame === 'rounded' ? Math.min(radius, heightMm / 2, widthMm / 2) : 0;
  const inner = (corner - rim) / scale;
  // Stay halfway across the rim, including along the 45° corner bisector.
  const edge = rim / 2 + Math.max(0, corner - rim / 2) * (1 - Math.SQRT1_2);
  let opening: Uint8Array | undefined;

  if (inner > 0) {
    opening = Uint8Array.from({ length: w * h }, (_, i) => {
      const x = i % w;
      const y = Math.floor(i / w);
      const dx = Math.max(0, inner - Math.min(x, w - 1 - x) - 0.5);
      const dy = Math.max(0, inner - Math.min(y, h - 1 - y) - 0.5);

      return dx && dy ? coverage(inner - Math.hypot(dx, dy) - 0.2) : 255;
    });
  }

  return {
    edge,
    heightMm,
    offset: rim,
    opening,
    place: (plane: Plane) => ({ ...plane, height: h, width: w }),
    scale,
  };
}

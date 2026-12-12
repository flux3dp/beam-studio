import { SVGPathData as SVG } from 'svg-pathdata';

import type { Settings } from './build';
import type { Raster } from './contours';

export type Frame = 'bear' | 'eagle' | 'rectangle' | 'rounded';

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

/** The picker and every sheet use the same outline, in the caller's units. */
export function framePath(frame: Frame, w = width, h = height, radius = 42): string {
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

  const field = new Float32Array(width * height).fill(Infinity);
  const inside = new Uint8Array(field.length);

  for (let j = 1; j < points.length; j++) {
    const a = points[j - 1];
    const b = points[j];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;

    if (!length) continue;

    for (let y = 0; y < height; y++) {
      const v = y + 0.5 - a.y;

      if (a.y > y + 0.5 !== b.y > y + 0.5) {
        const end = a.x + (v * dx) / dy;

        for (let x = 0; x + 0.5 < end; x++) inside[y * width + x] ^= 1;
      }

      for (let x = 0; x < width; x++) {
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

  distances.set(frame, field);

  return field;
}

// Keep foreground details and the skyline together in the broad part of
// the silhouette. Extend the edge colours into the wings, head and feet.
const subjects = {
  bear: { cx: 96, cy: 59, span: 133 },
  eagle: { cx: 118, cy: 76, span: 118 },
};

interface Plane {
  field?: Uint8Array;
  pixels: Uint8Array;
}

function placeArtwork(
  frame: 'bear' | 'eagle',
  source: Raster,
  plane: Plane,
  { panX, panY, zoom }: Settings,
): Plane & Raster {
  const { height: h, width: w } = source;
  const subject = subjects[frame];
  const cx = subject.cx + (panX * width) / 100;
  const cy = subject.cy + (panY * height) / 100;
  // Fit square posters and landscape scenes to the same central band.
  const scale = (subject.span * zoom) / (100 * Math.max(w, 1.5 * h));
  const tone = (i: number) => {
    const value = plane.field?.[i];

    return value !== undefined && value < 128 === !!plane.pixels[i] ? value : plane.pixels[i] ? 0 : 255;
  };
  const field = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const v = Math.max(0, Math.min(h - 1, (y + 0.5 - cy) / scale + (h - 1) / 2));
    const row = Math.floor(v);
    const dy = v - row;

    for (let x = 0; x < width; x++) {
      const u = Math.max(0, Math.min(w - 1, (x + 0.5 - cx) / scale + (w - 1) / 2));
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
  const { frame, radius, rim, width: widthMm } = settings;
  const { height: h, width: w } = source;
  const animal = animalFrame(frame);
  const scale = animal ? widthMm / width : (widthMm - 2 * rim) / w;
  const heightMm = animal ? height * scale : h * scale + 2 * rim;
  const corner = frame === 'rounded' ? Math.min(radius, heightMm / 2, widthMm / 2) : 0;
  const inner = (corner - rim) / scale;
  // Stay halfway across the rim, including along the 45° corner bisector.
  const edge = rim / 2 + Math.max(0, corner - rim / 2) * (1 - Math.SQRT1_2);
  let opening: Uint8Array | undefined;

  if (animal) {
    opening = Uint8Array.from(animalDistances(frame), (d) => coverage(d - rim / scale));
  } else if (inner > 0) {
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
    offset: animal ? 0 : rim,
    opening,
    place: (plane: Plane) =>
      animal ? placeArtwork(frame, source, plane, settings) : { ...plane, height: h, width: w },
    scale,
  };
}

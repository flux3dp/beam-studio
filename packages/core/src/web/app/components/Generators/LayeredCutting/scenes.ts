import { SVGPathData as SVG } from 'svg-pathdata';

import type { Raster } from './contours';

export type Scene = 'alpine' | 'coast' | 'village';

const width = 240;
const height = 160;
const sky = 248;
// Each sheet owns a complete contour, even where a nearer sheet hides it.
// The grayscale composite is a view of these masks, never their source.
const tones = [180, 140, 112, 68, 5];
const light = 0;
const far = 1;
const middle = 2;
const near = 3;
const front = 4;

type Paint = (layer: number, d: string, scale?: number, x?: number, y?: number) => void;

// Sample the authored silhouettes in image space. Even-odd spans keep windows
// open to whatever was painted behind them. No canvas, fonts or external files.
function paintOn(planes: Uint8Array[]): Paint {
  return (layer, d, scale = 1, x = 0, y = 0) => {
    const rows: number[][] = Array.from({ length: height }, () => []);
    const path = new SVG(d).toAbs().normalizeHVZ().normalizeST().qtToC().scale(scale).translate(x, y);
    let px = 0;
    let py = 0;

    const line = (nx: number, ny: number) => {
      const start = Math.max(0, Math.ceil(Math.min(py, ny) - 0.5));
      const end = Math.min(height, Math.ceil(Math.max(py, ny) - 0.5));

      for (let i = start; i < end; i++) rows[i].push(px + ((nx - px) * (i + 0.5 - py)) / (ny - py));

      px = nx;
      py = ny;
    };

    for (const c of path.commands) {
      if (c.type === SVG.MOVE_TO) {
        px = c.x;
        py = c.y;
      } else if (c.type === SVG.LINE_TO) {
        line(c.x, c.y);
      } else if (c.type === SVG.CURVE_TO) {
        const ox = px;
        const oy = py;

        for (let i = 1; i <= 24; i++) {
          const t = i / 24;
          const s = 1 - t;
          const sample = (a: number, b: number, u: number, v: number) =>
            a * s ** 3 + 3 * b * t * s ** 2 + 3 * u * t ** 2 * s + v * t ** 3;

          line(sample(ox, c.x1, c.x2, c.x), sample(oy, c.y1, c.y2, c.y));
        }
      }
    }

    rows.forEach((row, i) => {
      row.sort((a, b) => a - b);

      const at = (v: number) => width * i + Math.min(width, Math.max(0, Math.ceil(v - 0.5)));

      for (let j = 1; j < row.length; j += 2) planes[layer].fill(1, at(row[j - 1]), at(row[j]));
    });
  };
}

// The bottom of each disc tucks into the ridge or horizon on the same sheet.
const sun = 'M-30 0C-30-16.6-16.6-30 0-30C16.6-30 30-16.6 30 0C30 16.6 16.6 30 0 30C-16.6 30-30 16.6-30 0Z';
const fir = `M0 0 Q6 12 14 21 Q18 26 8 25 Q14 33 21 39 Q25 44 11 43 Q17 51 27 57
  Q31 63 12 61 Q21 71 31 76 Q37 83 5 79 V99 H-5 V79 Q-37 83-31 76 Q-21 71-12 61
  Q-31 63-27 57 Q-17 51-11 43 Q-25 44-21 39 Q-14 33-8 25 Q-18 26-14 21 Q-6 12 0 0Z`;

function alpine(paint: Paint) {
  paint(light, sun, 1.4, 155, 48);
  paint(light, 'M0 48 Q56 40 108 62 T240 25 V160 H0Z');
  paint(light, 'M0 13 Q12 5 24 13 C34 4 49 1 59 13 Q72 12 74 24 H0Z');

  // A broad snowfield in the summit and a second, lower shoulder.
  paint(
    far,
    `M0 57 L26 36 L43 46 L58 33 L67 36 L95 10 L127 42 L137 39 L157 64 L172 45
    L179 47 L203 45 L240 65 V160 H0Z
    M71 50 L95 23 L112 44 V50 L102 44 L97 54 L89 41 L71 53Z`,
  );
  paint(middle, 'M0 67 Q27 52 53 62 C86 69 91 95 128 80 Q199 49 240 65 V160 H0Z');
  paint(middle, fir, 0.41, 14, 28);

  // Opposing banks leave a continuous S of water. The mountain sheet
  // underneath is unbroken, so there are no matching slits to register.
  paint(
    near,
    `M0 63 Q33 52 74 75 C103 93 165 95 115 106 C56 119 37 137 105 160 H0Z
    M240 50 Q214 53 179 73 Q158 84 125 88 C177 96 162 107 125 117 C83 129 155 130 197 160 H240Z`,
  );
  paint(near, fir, 0.7, 42, 27);
  paint(near, fir, 0.51, 59, 39);
  paint(near, fir, 0.57, 170, 38);
  paint(front, 'M0 89 C23 119 88 140 113 160 H0Z M240 101 Q217 121 142 128 Q162 146 195 160 H240Z');
  paint(front, fir, 1.06, 206, 18);
  paint(front, fir, 0.64, 167, 78);
  paint(front, fir, 0.75, 16, 65);
}

function coast(paint: Paint) {
  paint(light, sun, 1.31, 78, 46);
  paint(light, 'M0 62 Q36 68 62 76 Q126 94 240 74 V160 H0Z');
  paint(light, 'M240 20 Q226 12 215 20 Q203 18 194 29 H240Z');
  paint(far, 'M0 36 L24 39 L46 55 L57 54 L69 75 Q99 82 126 73 Q192 20 240 37 V160 H0Z');
  paint(middle, 'M0 65 C46 52 66 111 137 86 C199 66 216 59 240 70 V160 H0Z');

  // The lantern room, window and portal are intentional through-openings.
  paint(
    near,
    `M0 85 C23 80 46 87 65 105 Q103 136 144 95 L154 49 H145 V41 H152 V29 H145 L160 18
    V10 H168 V18 L184 29 H177 V41 H184 V49 H175 L184 92 L207 88 L220 76 L240 74 V160 H0Z
    M159 29 H170 V41 H159Z M161 58 H168 V67 H161Z M158 96 V84 Q164 74 171 84 V96Z`,
  );
  paint(
    front,
    `M0 104 C28 81 53 110 71 121 C104 144 128 128 151 118 Q164 112 151 123 C117 150 92 151 56 137
    C28 125 27 106 0 121Z
    M0 133 C51 109 69 204 168 118 Q189 98 215 105 L240 91 V160 H0Z`,
  );
}

const cottage = 'M0 0 V-23 H-5 L16-43 L37-23 H32 V0Z M11-24 H21 V-13 H11Z';
const cypress = 'M-4 0 V-16 C-22-26-10-73 0-85 C10-73 22-26 4-16 V0Z';

function village(paint: Paint) {
  paint(light, sun, 1.29, 82, 45);
  paint(light, 'M0 24 Q32 34 66 62 C123 88 173 14 240 15 V160 H0Z');
  paint(far, 'M0 46 C34 31 66 80 114 56 Q186 20 240 49 V160 H0Z');
  paint(far, cottage, 0.94, 56, 69);
  paint(far, cypress, 0.54, 182, 57);
  paint(far, cypress, 0.5, 204, 57);
  paint(middle, 'M0 79 Q27 81 93 93 Q113 99 181 82 Q201 78 240 72 V160 H0Z');
  paint(middle, cottage, 1.1, 23, 98);
  paint(middle, cottage, 1.12, 74, 98);
  paint(middle, cottage, 0.95, 179, 90);

  paint(near, 'M0 105 Q52 113 91 114 Q154 116 240 97 V160 H0Z');
  paint(near, cottage, 0.99, 53, 124);
  paint(near, cottage, 0.9, 97, 125);
  paint(near, cottage, 0.97, 160, 113);
  paint(near, `M130 114 V45 H124 L146 8 L166 45 H160 V114Z M139 69 V56 Q145 45 151 56 V69Z`);
  paint(front, 'M0 104 Q71 138 240 108 V160 H184 C184 117 134 117 134 160 H113 C113 117 63 117 63 160 H0Z');
  paint(front, cypress, 1.1, 16, 125);
  paint(front, cypress, 0.4, 40, 125);
  paint(front, cypress, 0.97, 223, 125);
}

const compositions = { alpine, coast, village };

export function scene(id: Scene): Raster {
  const planes = tones.map(() => new Uint8Array(width * height));
  const pixels = new Uint8Array(width * height).fill(sky);

  compositions[id](paintOn(planes));
  planes.forEach((plane, index) => {
    for (let i = 0; i < pixels.length; i++) {
      if (plane[i]) pixels[i] = tones[index];
    }
  });

  return { height, pixels, planes, width };
}

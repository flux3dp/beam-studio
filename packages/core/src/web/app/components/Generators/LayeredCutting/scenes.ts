import { SVGPathData as SVG } from 'svg-pathdata';

import type { Raster } from './contours';

export type Scene = 'alpine' | 'coast' | 'village';

const width = 240;
const height = 160;
const sky = 248;
const light = 180;
const far = 140;
const middle = 112;
const near = 68;
const front = 5;

type Paint = (tone: number, d: string, scale?: number, x?: number, y?: number) => void;

// Sample the authored silhouettes in image space. Even-odd spans keep windows
// open to whatever was painted behind them. No canvas, fonts or external files.
function paintOn(pixels: Uint8Array): Paint {
  return (tone, d, scale = 1, x = 0, y = 0) => {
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

      for (let j = 1; j < row.length; j += 2) pixels.fill(tone, at(row[j - 1]), at(row[j]));
    });
  };
}

// The bottom of each disc tucks into the ridge or horizon on the same sheet.
const sun = 'M-30 0C-30-16.6-16.6-30 0-30C16.6-30 30-16.6 30 0C30 16.6 16.6 30 0 30C-16.6 30-30 16.6-30 0Z';
const fir = `M0 0 Q4 16 14 23 L6 21 Q11 34 20 39 L8 36 Q14 48 24 54 L10 51
  Q17 64 28 70 L10 66 Q18 75 33 82 Q19 84 4 78 L4 100 H-4 L-4 78
  Q-18 85-32 82 Q-17 75-11 65 L-28 70 Q-14 60-10 50 L-24 54 Q-12 45-8 35
  L-20 38 Q-9 28-6 21 L-14 23 Q-4 12 0 0 Z`;

function alpine(paint: Paint) {
  paint(light, sun, 1, 153, 44);
  paint(light, 'M0 22 Q20 24 33 19 Q53 10 67 23 Q80 21 90 29 H0Z M240 11 Q224 8 220 13 Q208 7 196 17 H240Z');
  paint(light, 'M0 66 L35 45 L65 68 L106 41 L164 71 L211 39 L240 64 V160 H0Z');

  // Snow tongues step down both flanks of the main summit.
  paint(
    far,
    'M0 60 L36 45 L57 56 L75 38 L82 39 L100 18 L115 36 L121 37 L149 63 L170 50 L183 56 L205 41 L240 63 V160 H0Z',
  );
  paint(light, 'M71 53 L100 18 L123 47 L110 39 L108 47 L99 34 L91 52 L89 41Z M160 68 L205 41 L191 60 L183 56Z');
  paint(middle, 'M0 94 L47 68 L61 81 L85 57 L110 77 L134 64 L151 78 L171 63 L180 70 L200 54 L240 58 V160 H0Z');
  paint(
    light,
    'M107 89 C146 88 180 99 130 111 C99 119 102 123 133 129 Q184 137 191 160 H86 C134 141 79 142 72 124 C65 107 184 101 107 89Z',
  );
  paint(near, 'M0 49 C49 56 47 82 106 94 Q123 96 114 100 C80 106 50 116 78 129 L100 160 H0Z');
  paint(near, 'M240 45 C199 79 189 70 142 86 C207 93 174 111 127 120 Q119 123 138 125 Q192 131 211 160 H240Z');
  paint(near, fir, 0.47, 65, 50);
  paint(near, fir, 0.33, 81, 61);
  paint(near, fir, 0.42, 178, 60);
  paint(near, fir, 0.57, 190, 42);

  paint(front, 'M0 109 C34 102 62 139 106 144 Q124 147 111 160 H0Z M240 98 Q215 125 159 128 Q219 133 218 160 H240Z');
  paint(front, fir, 1.11, 22, 5);
  paint(front, fir, 0.4, 62, 94);
  paint(front, fir, 0.94, 213, 25);
  paint(front, fir, 0.42, 177, 93);
}

function coast(paint: Paint) {
  paint(light, sun, 1.12, 140, 58);
  paint(light, 'M0 76 L49 60 L114 83 H240 V160 H0Z');
  paint(light, 'M240 14 Q218 7 207 18 Q202 16 193 24 H240Z M0 27 Q14 19 32 27 L44 32 H0Z');
  paint(far, 'M240 37 Q224 39 219 47 L207 50 L203 59 L192 72 L192 86 H240Z');
  paint(far, 'M0 55 L35 61 L76 78 L121 89 H240 V160 H0Z M117 95 H168 L143 101Z');
  paint(middle, 'M0 75 Q55 63 88 89 L102 89 L113 100 Q162 111 240 90 V160 H0Z');

  // A beacon with an open lantern room, gallery and door cut all the way through.
  paint(
    near,
    `M48 96 L58 45 H51 V39 H56 V29 H52 L65 19 V13 H71 V19 L84 29 H80 V39 H85 V45 H78 L88 96Z
    M62 29 H74 V39 H62Z M65 54 H71 V63 H65Z M63 87 V78 Q68 68 73 78 V87Z`,
  );
  paint(near, 'M0 76 L29 73 L49 88 L81 88 L97 98 L117 104 L129 126 L150 160 H0Z');
  paint(
    near,
    'M240 76 C214 62 184 59 169 86 C205 70 193 105 171 111 C139 119 123 97 97 117 Q122 112 137 126 Q170 159 240 133Z',
  );
  paint(far, 'M240 88 C213 66 220 110 186 119 Q220 119 240 99Z');
  paint(front, 'M0 96 L39 99 L48 110 L67 113 L72 124 L92 128 L106 147 L149 160 H0Z');
  paint(front, 'M240 112 C203 139 193 144 153 127 Q117 111 92 136 C127 122 137 158 170 160 H240Z');
  paint(near, 'M240 140 Q202 159 170 143 Q197 168 240 153Z');
}

const house = `M0 0 V-24 H-6 L16-42 L38-24 H32 V0Z
  M6-23 H12 V-13 H6Z M20-23 H26 V-13 H20Z`;
const leaves = `M0 0 Q-9 22 11 30 Q6 14 17 10 Q27 23 17 35 L25 43 Q25 32 37 27
  Q44 40 31 50 L39 61 L34 65 L23 50 Q4 56-3 38 Q13 36 19 44 L11 35 Q-14 28 0 0 Z`;

function village(paint: Paint) {
  paint(light, sun, 0.95, 90, 48);
  paint(light, 'M0 31 C43 42 72 86 130 60 Q185 56 240 30 V160 H0Z');
  paint(far, 'M0 63 Q70 93 116 73 Q170 51 240 63 V160 H0Z');
  paint(middle, 'M0 76 Q77 81 144 96 Q180 79 240 77 V160 H0Z');
  paint(middle, house, 0.89, 22, 87);
  paint(middle, house, 0.8, 65, 94);
  paint(middle, house, 0.84, 157, 86);
  paint(middle, house, 0.88, 198, 80);
  paint(near, 'M128 114 V47 H123 L139 10 L155 47 H150 V114Z M135 65 V54 Q139 47 143 54 V65Z');
  paint(near, 'M0 115 Q57 100 95 105 Q181 84 240 100 V160 H0Z');
  paint(near, house, 1.08, 43, 114);
  paint(near, house, 1.07, 85, 115);
  paint(near, house, 1.05, 156, 107);
  paint(middle, 'M76 160 C82 117 116 117 122 160Z M131 160 C133 103 180 103 181 160Z');
  paint(front, 'M0 112 Q37 104 97 160 H0Z M240 96 Q220 124 183 134 L155 160 H240Z');
  paint(front, leaves, 1.1, 6, 61);
  paint(front, leaves, 0.8, 43, 104);
  paint(front, leaves, 1.04, 195, 70);
}

const compositions = { alpine, coast, village };

export function scene(id: Scene): Raster {
  const pixels = new Uint8Array(width * height).fill(sky);

  compositions[id](paintOn(pixels));

  return { height, pixels, width };
}

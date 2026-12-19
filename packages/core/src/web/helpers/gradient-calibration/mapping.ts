import type { Profile } from './model';

type Pass = { end: number; index: number; start: number };
export interface Mapping {
  after: Uint8Array;
  before: Uint8Array;
  command: Uint8Array;
  owner: Uint8Array;
  passes: Pass[];
}

export interface Raster {
  data: Uint8Array;
  height: number;
  width: number;
}

const brightness = (depth: number) => Math.round(255 * (1 - depth));

// Commands run in the opposite direction from RGB values. Each output pixel belongs
// to at most one pass. Never add two independently measured densities together.
export function compileMapping(profile: Profile, selected: number[]): Mapping {
  const { chart, rows } = profile;
  const order = [...new Set(selected)];

  if (!order.length || order.some((i) => !Number.isInteger(i) || !rows[i])) throw new Error('settings');

  // End at the deepest measurable pass. Prefer the faster setting within each
  // lighter band, without forcing a shallow pass to extrapolate into shadows.
  order.sort((a, b) => rows[a].contrast - rows[b].contrast || chart.settings[b].speed - chart.settings[a].speed);

  const max = rows[order[order.length - 1]].contrast;
  const passes: Pass[] = [];
  // Work back from black to reserve a distinct interval for every checked
  // setting, including two shallow responses that saturate at the same tone.
  let available = 255;

  for (let pos = order.length - 1; pos >= 0; pos--) {
    const index = order[pos];
    const cap = Math.floor(255 * (rows[index].contrast / max));
    const end = Math.min(available, cap);

    if (end < 1) throw new Error('settings');

    if (passes.length) passes[0].start = end + 1;

    passes.unshift({ end, index, start: 1 });
    // Balance the remaining settings within the tones they can reach.
    available = Math.round((end * pos) / (pos + 1));
  }

  const before = new Uint8Array(256);
  const after = new Uint8Array(256);
  const command = new Uint8Array(256);
  const owner = new Uint8Array(256);

  owner.fill(255);
  after[0] = before[0] = 255;

  let previous = 0;

  for (const pass of passes) {
    const { index } = pass;
    const { lut, response } = rows[index];
    let upper = 0;
    let lower = 0;

    for (let i = pass.start; i <= pass.end; i++) {
      const target = (i * max) / 255;
      let drive = lut[i];

      if (order.length > 1) {
        // Scan the fitted curve once per setting. Crossing a pass boundary
        // may change command brightness but must not reverse estimated tone.
        while (upper < 255 && response[upper] < Math.max(target, previous)) {
          if (response[upper] > response[lower]) lower = upper;

          upper++;
        }
        drive = response[lower] >= previous && target - response[lower] <= response[upper] - target ? lower : upper;
      }

      owner[i] = index;
      command[i] = drive;
      previous = response[drive];
      after[i] = brightness(previous);
      before[i] = brightness(rows[selected[0]].response[i]);
    }
  }

  return { after, before, command, owner, passes };
}

export function density(rgba: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(rgba.length / 4);

  for (let i = 0, j = 0; i < out.length; i++, j += 4) {
    const light = Math.round(0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2]);

    out[i] = Math.round(((255 - light) * rgba[j + 3]) / 255);
  }

  return out;
}

export type View = 'after' | 'before' | 'mapped' | 'original';

export function paint(target: Uint8ClampedArray, source: Uint8Array, map: Mapping, view: View, pass?: number) {
  const predicted = view === 'before' || view === 'after' ? map[view] : null;

  for (let i = 0, j = 0; i < source.length; i++, j += 4) {
    const tone = source[i];
    const drive = pass === undefined || pass === map.owner[tone] ? map.command[tone] : 0;
    const v = predicted ? predicted[tone] : 255 - (view === 'original' ? tone : drive);

    target[j] = target[j + 1] = target[j + 2] = v;
    target[j + 3] = pass !== undefined && drive === 0 ? 0 : 255;
  }
}

const ramp = Uint8Array.from({ length: 256 }, (_, i) => i);

// Map full-resolution tones before reducing the preview. A box containing light
// and dark stripes must show contributions from BOTH passes, even one pixel wide.
export function paintPreview(pixels: ImageData, source: Raster, map: Mapping, view: View, pass?: number) {
  const { data, height, width } = pixels;
  const { data: tones, height: h, width: w } = source;

  if (w === width && h === height) {
    paint(data, tones, map, view, pass);

    return;
  }

  const table = new Uint8ClampedArray(256 * 4);

  paint(table, ramp, map, view, pass);

  const samples = Uint8Array.from(ramp, (tone) => table[4 * tone]);
  const sums = new Uint32Array(width);
  const columns = Uint16Array.from({ length: width + 1 }, (_, i) => Math.floor((i * w) / width));

  for (let y = 0, offset = 0; y < height; y++) {
    const top = Math.floor((y * h) / height);
    const bottom = Math.floor(((y + 1) * h) / height);

    sums.fill(0);
    for (let row = top; row < bottom; row++) {
      let start = row * w;

      for (let x = 0; x < width; x++) {
        const end = row * w + columns[x + 1];
        let total = 0;

        while (start < end) total += samples[tones[start++]];
        sums[x] += total;
      }
    }
    for (let x = 0; x < width; x++, offset += 4) {
      const area = (bottom - top) * (columns[x + 1] - columns[x]);
      const gray = Math.round(sums[x] / area);

      data[offset] = data[offset + 1] = data[offset + 2] = gray;
      data[offset + 3] = 255;
    }
  }
}

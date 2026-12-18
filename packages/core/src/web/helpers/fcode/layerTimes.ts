import { parseFcode, Reader, walkContentEntries } from '@core/app/components/beambox/PathPreview/parseFcode';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';

export interface LayerTime {
  color?: string;
  name: string;
  seconds: number;
}

export interface LegacyJob {
  layers: Array<{ color?: string; name: string; power: number }>;
  seconds: number;
}

const validColor = (value: unknown) => (typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : undefined);

// Scan structure only. CONT may contain very large raster and printer scripts, and a thumbnail
// can contain arbitrary bytes including the string "INFO". Only TASKs own layer estimates.
export const readLayerTimes = (buffer: ArrayBuffer): LayerTime[] | undefined => {
  try {
    const reader = new Reader(buffer);

    if (!/^FCx000[2-9]\n$/.test(reader.utf8(8)) || reader.tag() !== 'FILE') return;

    const fileLength = reader.u32();

    reader.pos += fileLength + 4;

    let tag = reader.tag();

    if (tag === 'PREV') {
      while ((tag = reader.tag()) !== 'CONT') {
        reader.pos -= 4;

        const size = reader.u32();

        reader.pos += size;
      }
    }

    if (tag !== 'CONT') return;

    const length = reader.u32();
    const end = reader.pos + length;

    if (end + 4 > buffer.byteLength) return;

    const result: LayerTime[] = [];
    let pending = false;

    for (const entry of walkContentEntries(buffer, reader.pos, end)) {
      if (entry.end > end) return;

      if (entry.tag === 'TASK') {
        if (pending) return;

        pending = true;
      } else if (entry.tag === 'INFO') {
        if (!pending) return;

        reader.pos = entry.bodyStart;

        const { display_color, name, time_cost } = JSON.parse(reader.utf8(entry.end - entry.bodyStart)) as Record<
          string,
          unknown
        >;

        if (
          typeof name !== 'string' ||
          !name.trim() ||
          typeof time_cost !== 'number' ||
          !Number.isFinite(time_cost) ||
          time_cost < 0
        ) {
          return;
        }

        // Swiftray escapes non-ASCII UTF-16 units before serializing the JSON.
        const title = toDisplayLayerName(
          name.replace(/\\u([\da-f]{4})/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16))),
        );

        if (!title.trim()) return;

        result.push({ color: validColor(display_color), name: title, seconds: time_cost });
        pending = false;
      }
    }

    if (!pending && result.length) return result;
  } catch {
    // Optional metadata must never prevent an estimate or a preview.
    return;
  }
};

// Both v1 generators emit a negative PWM limit at each layer start, before all of its repeats.
// Require a complete match with the captured output order. Use physical XY moves (one move per
// raster sweep) as weights against the native estimate. Keep preamble travel outside the rows.
export const createLegacyTimer = (buffer: ArrayBuffer, job?: LegacyJob, timingOnly = false) => {
  if (!job?.layers.length || new Reader(buffer).utf8(8) !== 'FCx0001\n') return;

  const { layers, seconds } = job;
  const weights = layers.map(() => 0);
  let index = -1;
  let total = 0;
  let valid = true;

  return {
    invalidate: () => {
      valid = false;
    },
    move: (dx: number, dy: number, feed: number) => {
      const duration = Math.sqrt(dx * dx + dy * dy) / feed;

      if (duration < 0) valid = false;

      total += duration;

      if (index >= 0 && valid) weights[index] += duration;
    },
    power: (limit: number) => {
      index += 1;

      if (!layers[index] || Math.abs(layers[index].power - limit * 100) > 0.001) valid = false;
    },
    result: (): LayerTime[] | undefined => {
      if (!valid || index + 1 !== layers.length || !Number.isFinite(total) || total <= 0) return;

      if (!Number.isFinite(seconds) || seconds < 0) return;

      return layers.map(({ color, name }, i) => ({
        color: validColor(color),
        name,
        seconds: (weights[i] / total) * seconds,
      }));
    },
    timingOnly,
  };
};

export const estimateLayerTimes = (buffer: ArrayBuffer, legacy?: LegacyJob) => {
  const timer = createLegacyTimer(buffer, legacy, true);

  if (!timer) return readLayerTimes(buffer);

  parseFcode(buffer, timer);

  return timer.result();
};

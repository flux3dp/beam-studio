/// <reference path="./GcodePreview.d.ts" />
import { createLegacyTimer, type LayerTime, type LegacyJob, readLayerTimes } from '@core/helpers/fcode/layerTimes';
import { GcodePreview } from '@core/helpers/path-preview/draw-commands/GcodePreview';

import { parseFcode, PRINTER_CHANNEL_T, RASTER_T, RASTER_TRAVEL_T } from './parseFcode';
import { getPathLegendContent } from './pathLegend';
import type { FcodeTask } from './sliceFcode';
import { parseGcode } from './tmpParseGcode';

interface SimulationLayerEnd {
  color?: string;
  end: number;
  name: string;
}

export type TaskInput = { blob: Blob; dpmm: number } & (
  | { kind: 'fcode'; legacy?: LegacyJob; spinning: null | { axisY: number; ratio: number; v2: boolean } }
  | { kind: 'gcode'; rotaryRatio: number; useSwiftray: boolean }
  | { kind: 'simulation'; layerEnds?: SimulationLayerEnd[] }
);

interface PackedTask extends Omit<FcodeTask, 'parsedGcode'> {
  chunks: Array<Float64Array<ArrayBuffer>>;
  maxChunkSize: number;
  recordOffsets: Float64Array<ArrayBuffer>;
}

// Only the arrival record of the selected segment is needed for slicing. Keep the
// parser's chunk boundaries and doubles, without rebuilding millions of JS numbers.
export const unpackTask = ({ chunks, maxChunkSize, ...task }: PackedTask): FcodeTask => ({
  ...task,
  parsedGcode: {
    getItem: (i) => chunks[Math.floor(i / maxChunkSize)][i % maxChunkSize],
  },
});

// parseFcode renders ink as zero-time strokes after each real print-head sweep. Only
// this precise sequence may carry NaN separators and feedrates in a simulation.
// Require the cursor to return to the sweep end before physical motion resumes.
const validSimulation = (records: Float64Array): boolean => {
  if (records.length < 27 || records.length % 9) return false;

  const inkPoint = (i: number, active: number, tag: number) =>
    records[i] === active &&
    records[i + 3] === 0 &&
    records[i + 4] === 0 &&
    Number.isNaN(records[i + 5]) &&
    records[i + 6] === 0 &&
    (active ? records[i + 7] > 0 && records[i + 7] <= 255 : records[i + 7] === 0) &&
    records[i + 8] === tag;

  for (let i = 0; i < records.length; i += 9) {
    if (!Number.isNaN(records[i + 5])) {
      for (let j = i; j < i + 9; j++) if (!Number.isFinite(records[j])) return false;

      const tag = records[i + 8];

      if ((i && records[i + 5] <= 0) || (tag !== 0 && tag !== RASTER_T && tag !== RASTER_TRAVEL_T)) return false;

      continue;
    }

    const sweep = i - 9;

    if (sweep < 9 || records[sweep] !== 0 || Number.isNaN(records[sweep + 5])) return false;

    let hasInk = false;

    for (;;) {
      if (!inkPoint(i, 0, 0) || !Number.isNaN(records[i + 1]) || !Number.isNaN(records[i + 2])) return false;

      i += 9;

      const tag = records[i + 8];

      if (tag === 0) {
        if (
          !hasInk ||
          !inkPoint(i, 0, 0) ||
          records[i + 1] !== records[sweep + 1] ||
          records[i + 2] !== records[sweep + 2]
        ) {
          return false;
        }

        break;
      }

      if (
        !Number.isInteger(tag) ||
        tag < PRINTER_CHANNEL_T ||
        tag > PRINTER_CHANNEL_T + 4 ||
        !inkPoint(i, 0, tag) ||
        !inkPoint(i + 9, 1, tag) ||
        !Number.isFinite(records[i + 1]) ||
        !Number.isFinite(records[i + 2]) ||
        !Number.isFinite(records[i + 10]) ||
        records[i + 2] !== records[i + 11]
      ) {
        return false;
      }

      hasInk = true;
      i += 18;
    }
  }

  return true;
};

// The renderer already accounts for accelerations, raster travel and zero-time ink records.
// Each interval is cumulative minutes through one arrival. Repeats share a single boundary.
const simulationTimes = (ends: SimulationLayerEnd[], intervals: ArrayLike<number>): LayerTime[] | undefined => {
  const times: LayerTime[] = [];
  let previous = 0;

  for (const { color, end, name } of ends) {
    const elapsed = intervals[end - 1] * 60;

    if (!name || !Number.isFinite(elapsed) || elapsed < previous) return undefined;

    times.push({ color, name, seconds: elapsed - previous });
    previous = elapsed;
  }

  return times;
};

export const prepareTask = async (input: TaskInput) => {
  const preview = new GcodePreview();
  let task: null | PackedTask = null;
  let gcode: Blob | null = null;
  let legend;
  let layerTimes: LayerTime[] | undefined;

  if (input.kind === 'simulation') {
    const records = new Float64Array(await input.blob.arrayBuffer());

    if (!validSimulation(records)) {
      throw new Error('Invalid simulation');
    }

    const parsed = { getItem: (index: number) => records[index], length: records.length };

    preview.setParsedGcode(parsed, false, input.dpmm);

    if (input.layerEnds?.length) layerTimes = simulationTimes(input.layerEnds, preview.timeInterval);

    legend = getPathLegendContent(parsed, true);
  } else if (input.kind === 'gcode') {
    let text = await input.blob.text();

    if (!input.useSwiftray) {
      const lines = text.split('\n');

      lines.splice(5, 0, 'G1 X0 Y0');
      text = lines.join('\n');
    }

    if (text.length <= 83) throw new Error('Missing GCode instructions');

    const parsed = parseGcode(text, true);

    preview.setParsedGcode(parsed, true, input.dpmm, input.rotaryRatio);
    legend = getPathLegendContent(parsed, false);
    // Keep the lazily read resume source out of the structured-clone string path.
    gcode = input.useSwiftray ? input.blob : new Blob([text]);
  } else {
    const buffer = await input.blob.arrayBuffer();
    const timer = createLegacyTimer(buffer, input.legacy);
    const {
      metadata: _metadata,
      parsedGcode,
      rasterTravelSegments,
      recordOffsets,
      ...events
    } = parseFcode(buffer, timer);

    layerTimes = timer ? timer.result() : readLayerTimes(buffer);

    const { spinning } = input;
    const rotary = spinning && {
      axisY: spinning.axisY,
      ratio: spinning.ratio,
      scaledYFrom: spinning.v2 ? Infinity : (events.pauseEvents.find(([, cmd]) => cmd === 6)?.[0] ?? Infinity),
    };

    if (!parsedGcode.length) throw new Error('Missing FCode instructions');

    preview.setParsedGcode(parsedGcode, false, input.dpmm, 1, rotary, rasterTravelSegments);
    legend = getPathLegendContent(parsedGcode, true, !spinning);
    task = {
      ...events,
      buffer,
      chunks: parsedGcode.chunks.map((chunk) => Float64Array.from(chunk)),
      maxChunkSize: parsedGcode.maxChunkSize,
      recordOffsets: Float64Array.from(recordOffsets),
    };
  }

  const timeInterval = Float64Array.from(preview.timeInterval);
  const transfer: ArrayBuffer[] = [timeInterval.buffer];

  if (preview.array) transfer.push(preview.array.buffer);

  if (task) transfer.push(task.buffer, task.recordOffsets.buffer, ...task.chunks.map((chunk) => chunk.buffer));

  return {
    result: {
      gcode,
      layerTimes,
      legend,
      preview: { ...preview, timeInterval },
      task,
    },
    transfer,
  };
};

export type PreparedTask = Awaited<ReturnType<typeof prepareTask>>['result'];
export type TaskResponse = PreparedTask | { error: string };

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';

import { GcodePreview } from '@core/helpers/path-preview/draw-commands/GcodePreview';

import { parseFcode } from './parseFcode';
import { prepareTask, unpackTask } from './prepareTask';
import { sliceFcode } from './sliceFcode';
import { parseGcode } from './tmpParseGcode';

// The core Jest configuration transpiles TS only. Compile the original ESM renderer
// here so the parity assertions exercise its real timing and interpolation logic.
jest.mock('@core/helpers/path-preview/draw-commands/GcodePreview', () => {
  const { readFileSync } = jest.requireActual('node:fs');
  const { compileFunction } = jest.requireActual('node:vm');
  const ts = jest.requireActual('typescript');
  const path = require.resolve('@core/helpers/path-preview/draw-commands/GcodePreview');
  const { outputText } = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const renderer = {};

  compileFunction(outputText, ['require', 'exports'])(require, renderer);

  return renderer;
});

// jsdom's structuredClone polyfill doesn't detach transferables.
const roundTrip = <T>(value: T, transfer: ArrayBuffer[]): T => {
  const { port1, port2 } = new MessageChannel();

  try {
    port1.postMessage(value, transfer);

    return receiveMessageOnPort(port2)!.message;
  } finally {
    port1.close();
    port2.close();
  }
};

const readBytes = (blob: globalThis.Blob) =>
  new Promise<Uint8Array>((resolve) => {
    const reader = new FileReader();

    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.readAsArrayBuffer(blob);
  });

// jsdom's Blob lacks these readers. Keep the browser Blob contract for worker inputs.
class InputBlob extends Blob {
  override async arrayBuffer() {
    return (await readBytes(this)).slice().buffer;
  }

  override async text() {
    return new TextDecoder().decode(await this.arrayBuffer());
  }
}

const buildFcode = () => {
  const float = (n: number) => Array.from(new Uint8Array(new Float32Array([n]).buffer));
  const script = [
    240,
    ...float(7500),
    ...float(2),
    ...float(5),
    6,
    7,
    2,
    0,
    0,
    0,
    32,
    ...float(50),
    240,
    ...float(1200),
    ...float(4),
    ...float(9),
    176,
    ...float(7),
    ...float(11),
    176,
    ...float(10),
    ...float(13),
  ];

  return Uint8Array.from([
    ...new TextEncoder().encode('FCx0001\n'),
    script.length,
    0,
    0,
    0,
    ...script,
    ...Array(12).fill(0),
  ]);
};

describe('task preparation transfer', () => {
  it('plays local travel and cut records without creating a resumable job', async () => {
    const records = new Float64Array([
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, -4, 0, 0, 7500, 0, 0, 0, 1, 6, -8, 0, 0, 1200, 0, 1, 0,
    ]);
    const { result, transfer } = await prepareTask({ blob: new InputBlob([records]), dpmm: 10, kind: 'simulation' });
    const output = roundTrip(result, transfer);

    expect(output.preview.g0DistReal).toBeCloseTo(5);
    expect(output.preview.g1DistReal).toBeCloseTo(5);
    expect(output.task).toBeNull();
    expect(output.gcode).toBeNull();
  });

  it('takes layer times from cumulative arrival intervals, leaving return travel outside both layers', async () => {
    const records = new Float64Array([
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 10, 0, 0, 0, 7500, 0, 0, 0, 1, 80, 0, 0, 0, 600, 0, 1, 0, 1, 10, 0, 0, 0, 600, 0, 1,
      0, 1, 25, 0, 0, 0, 900, 0, 1, 0, 0, 0, 0, 0, 0, 7500, 0, 0, 0,
    ]);
    const input = { blob: new InputBlob([records]), dpmm: 10, kind: 'simulation' as const };
    const { result, transfer } = await prepareTask({
      ...input,
      layerEnds: [
        { color: '#cc1144', end: 3, name: 'Two passes' },
        { end: 4, name: 'Cut' },
      ],
    });
    const { layerTimes, preview } = roundTrip(result, transfer);
    const times = preview.timeInterval;

    expect(layerTimes).toEqual([
      { color: '#cc1144', name: 'Two passes', seconds: times[2] * 60 },
      { name: 'Cut', seconds: times[3] * 60 - times[2] * 60 },
    ]);
    expect(times[3]).toBeLessThan(times[4]);

    const invalid = await prepareTask({ ...input, layerEnds: [{ end: 6, name: 'Unmapped' }] });

    expect(invalid.result.layerTimes).toBeUndefined();
    expect(invalid.result.preview.timeInterval).toEqual(times);
  });

  const printSweep = () => {
    const gap = [0, Number.NaN, Number.NaN, 0, 0, Number.NaN, 0, 0, 0];
    const ink = (tag: number) => [
      ...gap,
      0,
      1,
      -2,
      0,
      0,
      Number.NaN,
      0,
      0,
      tag,
      1,
      4,
      -2,
      0,
      0,
      Number.NaN,
      0,
      128,
      tag,
    ];

    return new Float64Array([
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      6,
      0,
      0,
      0,
      7500,
      0,
      0,
      0,
      ...ink(7),
      ...ink(8),
      ...ink(9),
      ...ink(10),
      ...ink(11),
      ...gap,
      0,
      6,
      0,
      0,
      0,
      Number.NaN,
      0,
      0,
      0,
    ]);
  };

  it('keeps print channels visible while charging only the physical sweep', async () => {
    const records = printSweep();
    const { result, transfer } = await prepareTask({ blob: new InputBlob([records]), dpmm: 10, kind: 'simulation' });
    const { legend, preview, task } = roundTrip(result, transfer);

    expect(legend).toEqual({ hasLaser: false, hasPrint: true });
    expect(task).toBeNull();
    expect(preview.g0DistReal).toBeCloseTo(6);
    expect(preview.g1DistReal).toBe(0);
    expect(preview.g1TimeReal).toBe(0);
    expect(preview.g0TimeReal).toBeGreaterThan(0);
    expect(preview.minX).toBe(1);
    expect(preview.maxX).toBe(4);
    expect(preview.timeInterval.every(Number.isFinite)).toBe(true);
  });

  it('resumes laser motion at the head position after printing', async () => {
    const records = new Float64Array([...printSweep(), 1, 9, -4, 0, 0, 1200, 0, 1, 0]);
    const { result } = await prepareTask({ blob: new InputBlob([records]), dpmm: 10, kind: 'simulation' });

    expect(result.legend).toEqual({ hasLaser: true, hasPrint: true });
    expect(result.preview.g1DistReal).toBeCloseTo(5);
  });

  it.each([
    [2, 1, 1], // not a separator
    [3, 2, Number.NaN], // corrupt ink position
    [4, 8, 12], // mismatched channel
    [4, 7, Infinity], // invalid coverage
    [18, 1, 4], // wrong return point
  ])('rejects malformed print record %d slot %d', async (index, field, value) => {
    const records = printSweep();

    records[index * 9 + field] = value;
    await expect(prepareTask({ blob: new InputBlob([records]), dpmm: 10, kind: 'simulation' })).rejects.toThrow(
      'Invalid simulation',
    );
  });

  it('rejects corrupted local coordinates', async () => {
    const invalid = new Float64Array(27);

    invalid[19] = Number.NaN;
    await expect(prepareTask({ blob: new InputBlob([invalid]), dpmm: 10, kind: 'simulation' })).rejects.toThrow(
      'Invalid simulation',
    );
  });

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('interpolates the first segment and skips instantaneous records at exact boundaries', async () => {
    const { result } = await prepareTask({
      blob: new InputBlob([buildFcode()]),
      dpmm: 10,
      kind: 'fcode',
      spinning: null,
    });
    const playback = Object.assign(new GcodePreview(), result.preview);
    const [first] = playback.timeInterval;
    const start = playback.getSimTimeInfo(first / 2);

    expect(start).toMatchObject({ index: 0, next: [4, -9], position: [3, 7] });

    const slice = sliceFcode(unpackTask(result.task!), start);
    const { parsedGcode } = parseFcode((await readBytes(slice!)).slice().buffer);

    // After homing and travel, the first live segment begins midway through the original cut.
    const firstCut = Array.from({ length: parsedGcode.length / 9 }, (_, index) => index * 9).find(
      (offset) => parsedGcode.getItem(offset) === 1,
    )!;

    expect([-8, -7, 1, 2].map((slot) => parsedGcode.getItem(firstCut + slot))).toEqual([3, -7, 4, -9]);
    expect(playback.getSimTimeInfo(first)).toMatchObject({ index: 1, position: [4, 9] });
    playback.timeInterval[1] = first;
    expect(playback.getSimTimeInfo(first)).toMatchObject({ index: 2, position: [7, 11] });
    expect(playback.getSimTimeInfo(playback.timeInterval[2]).index).toBe(-1);
    expect(playback.getSimTimeInfo(Number.NaN).index).toBe(-1);
  });

  it('transfers native layer timing with the preview', async () => {
    const bytes = readFileSync(join(__dirname, '../../../../assets/fcode/ador-ir.fc'));
    const { result, transfer } = await prepareTask({
      blob: new InputBlob([Uint8Array.from(bytes)]),
      dpmm: 10,
      kind: 'fcode',
      spinning: null,
    });

    expect(roundTrip(result, transfer).layerTimes).toEqual([{ color: '#333333', name: '預設圖層', seconds: 4.4 }]);
  });

  it('retains machine coordinates, rotary offsets, slices and timing', async () => {
    const bytes = buildFcode();
    const { result, transfer } = await prepareTask({
      blob: new InputBlob([bytes]),
      dpmm: 10,
      kind: 'fcode',
      spinning: { axisY: 5, ratio: 2, v2: false },
    });
    const { legend, preview, task } = roundTrip(result, transfer);
    const actual = unpackTask(task!);
    const parsed = parseFcode(bytes.buffer);
    const expected = new GcodePreview();

    expected.setParsedGcode(parsed.parsedGcode, false, 10, 1, { axisY: 5, ratio: 2, scaledYFrom: 1 });
    expect(preview.array).toEqual(expected.array);
    expect(Array.from(preview.timeInterval)).toEqual(expected.timeInterval);
    expect(legend).toEqual({ hasLaser: true, hasPrint: false });
    expect(actual.pauseEvents).toEqual([[1, 6]]);
    expect(actual.moduleEvents).toEqual([[1, 2]]);
    expect(Array.from(actual.recordOffsets)).toEqual(parsed.recordOffsets);
    expect(new Uint8Array(actual.buffer)).toEqual(bytes);
    expect(result.task!.buffer.byteLength).toBe(0);

    const playback = Object.assign(new GcodePreview(), preview);
    const time = (preview.timeInterval[0] + preview.timeInterval[1]) / 2;
    const cut = playback.getSimTimeInfo(time);

    expect(cut).toEqual(expected.getSimTimeInfo(time));
    expect(cut.index).toBe(1);

    const before = sliceFcode({ ...parsed, buffer: bytes.buffer }, cut);
    const after = sliceFcode(actual, cut);

    expect(after).not.toBeNull();
    expect(await readBytes(after!)).toEqual(await readBytes(before!));
  });

  it('keeps Promark dwell times and does not tag dots as print channels', async () => {
    const text =
      ';CONFIG RESET\n;CONFIG INNER_ENGRAVING=1\nG90\nT10\nM3S0\nG1F240000X10Y20S0\nF1200S150\nX10.02\nX10.07\nM2';
    const { result, transfer } = await prepareTask({
      blob: new InputBlob([text]),
      dpmm: 10,
      kind: 'gcode',
      rotaryRatio: 2,
      useSwiftray: true,
    });
    const { legend, preview, task } = roundTrip(result, transfer);
    const expected = new GcodePreview();

    expected.setParsedGcode(parseGcode(text, true), true, 10, 2);
    expect(legend).toEqual({ hasLaser: true, hasPrint: false });
    expect(task).toBeNull();
    expect(preview.array).toEqual(expected.array);
    expect(Array.from(preview.timeInterval)).toEqual(expected.timeInterval);
  });
});

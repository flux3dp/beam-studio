import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

import getClipperLib from '@core/helpers/clipper/getClipperLib';

import type { NestJob, NestResult } from './placement';
import { inspectPlacement } from './placement';
import type { NestEngine } from './session';

const load = (name: string) => readFileSync(join(process.cwd(), 'packages/core/public/js/lib/svg-nest', name), 'utf8');

// Execute the bundled search, generated worker functions, geometry and Clipper. Only the
// browser's Worker transport and 100 ms scheduler are replaced for deterministic delivery.
const solver = () => {
  const queue: Array<() => void> = [];

  class Worker {
    onmessage: (event: { data: unknown }) => void;
    context = createContext({
      importScripts: (...names: string[]) => names.forEach((name) => runInContext(load('util/' + name), this.context)),
      navigator,
      postMessage: (data: unknown) => queue.push(() => this.onmessage({ data })),
    });

    constructor() {
      this.context.self = this.context;
    }

    postMessage(data: unknown) {
      if (typeof data === 'string') runInContext(data, this.context);
      else this.context.onmessage({ data });
    }

    terminate() {}
  }

  let search: () => void;
  const context = createContext({
    clearInterval: jest.fn(),
    ClipperLib: getClipperLib(),
    navigator,
    setInterval: (callback: () => void) => {
      search = callback;
    },
    Worker,
  });

  context.window = context;
  for (const file of ['svgnest.js', 'util/geometryutil.js', 'util/parallel.js']) runInContext(load(file), context);

  const engine: NestEngine = context.SvgNest;
  const start = (job: NestJob) => {
    const receive = jest.fn((result: NestResult) => inspectPlacement(job, result).type === 'ready');

    engine.config(job);
    engine.nestElements(
      rectangle(0, 0, 4000, 3750),
      job.parts.map(({ points }, id) => Object.assign([...points], { id })),
      undefined,
      receive,
    );
    search();

    return receive;
  };

  return {
    engine,
    flush: () => {
      while (queue.length) queue.shift()!();
    },
    start,
  };
};

const rectangle = (x: number, y: number, w: number, h: number) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

const job: NestJob = {
  boundary: { maxX: 4000, maxY: 3750, minX: 0, minY: 0 },
  parts: [100, 900].map((x) => ({ label: String(x), points: rectangle(x, x, 3000, 2300) })),
  rotations: 1,
  spacing: 20,
};

describe('bundled SvgNest', () => {
  test.each([1, 4] as const)('uses two sheets for 300 × 230 mm parts with %i orientation(s)', (rotations) => {
    const { flush, start } = solver();
    const input = { ...job, rotations };
    const receive = start(input);

    flush();
    expect(receive).toHaveBeenCalledTimes(1);
    expect(inspectPlacement(input, receive.mock.calls[0][0])).toMatchObject({
      count: 1,
      other: [{ label: expect.any(String) }],
      oversized: [],
      total: 2,
      type: 'partial',
      unplaced: [],
    });
  });

  test('stacks both half-size parts with a single 2 mm gap', () => {
    const { flush, start } = solver();
    const input = { ...job, parts: [100, 900].map((x) => ({ label: String(x), points: rectangle(x, x, 1500, 1150) })) };
    const receive = start(input);

    flush();
    expect(receive).toHaveBeenCalledTimes(1);
    expect(inspectPlacement(input, receive.mock.calls[0][0])).toMatchObject({
      outlines: [20, 1190].map((top) =>
        rectangle(20, top, 1500, 1150).map(({ x, y }) => ({ x: expect.closeTo(x, 6), y: expect.closeTo(y, 6) })),
      ),
      type: 'ready',
    });
  });

  test('a stopped run cannot publish into a restart or reuse its cache', () => {
    const { engine, flush, start } = solver();
    const old = start(job);

    engine.stop();

    const input = { ...job, parts: [{ label: 'large', points: rectangle(0, 0, 4100, 4100) }] };
    const receive = start(input);

    flush();
    expect(old).not.toHaveBeenCalled();
    expect(receive).toHaveBeenCalledTimes(1);
    expect(inspectPlacement(input, receive.mock.calls[0][0])).toMatchObject({
      count: 0,
      other: [],
      oversized: [{ label: 'large' }],
      type: 'partial',
    });
  });
});

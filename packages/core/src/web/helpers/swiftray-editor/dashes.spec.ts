import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import paper from 'paper';

import { readPaths, segmentPath } from '@core/app/svgedit/dashes/geometry';
import { dashedJobScene, expandGeneratedScene } from '@core/app/svgedit/dashes/jobScene';
import { cuttingPattern } from '@core/app/svgedit/dashes/pattern';

import { tryDashOutlines } from './client';
import { dashOutlines } from './dashes';
import { type DashOutline, type Engine, loadEngine, type Matrix } from './engine';

jest.mock('./client', () => ({ tryDashOutlines: jest.fn() }));

let engine: Engine;
const identity: Matrix = [1, 0, 0, 1, 0, 0];
const dash = (source: string, pattern: number[], offset = 0, matrix = identity) => {
  const result = dashOutlines(engine, [{ matrix, offset, pattern: cuttingPattern(pattern), source }]);

  if (result === 'dense') throw new Error('Unexpected density');

  return result[0];
};

beforeAll(async () => {
  const bytes = readFileSync(resolve(__dirname, '../../assets/assets/swiftray-editor/swiftray-editor.wasm'));

  engine = await loadEngine(Uint8Array.from(bytes).buffer);
});

beforeEach(() => {
  jest
    .mocked(tryDashOutlines)
    .mockReset()
    .mockImplementation(async (outlines) => dashOutlines(engine, outlines));
});

it('measures transformed curves in bed units while slicing local cubic controls', () => {
  const matrix: Matrix = [2, 0.25, 0.4, 1.5, -12, 200];
  const output = dash('M10 2c0 80 58 90 56 2s90 14 94 20q20 30 40 0t40 0', [20, 10], 2, matrix);
  const paths = readPaths(output).children as paper.Path[];

  expect(output).toMatch(/^M10 2C/);
  expect(output).not.toContain('L');
  expect(paths.length).toBeGreaterThan(10);
  paths.slice(0, -1).forEach((path, index) => {
    path.transform(new paper.Matrix(...matrix));
    expect(path.length).toBeCloseTo(index ? 20 : 18, 4);
  });
});

it('keeps physical spacing around a large circle independently of zoom', () => {
  const paths = readPaths(dash('M1000 0A1000 1000 0 1 1 -1000 0a1000 1000 0 1 1 2000 0', [20, 10])).children;

  expect(paths).toHaveLength(210);

  for (const [index, path] of (paths as paper.Path[]).entries()) {
    const angle = (30 * index) / 1000;
    const start = path.firstSegment.point;

    expect(start.x).toBeCloseTo(Math.cos(angle) * 1000, 2);
    expect(start.y).toBeCloseTo(Math.sin(angle) * 1000, 2);
  }
});

it.each([
  ['M0 0h20m10 5h10', [5, 5], 2],
  ['M0 0h20', [5, 5], -12],
  ['M0 0h21', [0, 10], 0],
  ['M0 0h10v10h-10Z', [12, 4], 0],
  ['M0 0h10v10h-10Z', [2, 0, 2, 5], 8],
  ['M0 0v3h9', [0, 0, 3, 1], 0],
] as const)('matches the legacy centerline for %s with %j at offset %d', (source, array, offset) => {
  expect(dash(source, [...array], offset)).toBe(segmentPath(source, [...array], offset, new paper.Matrix()));
});

it('restarts phase after a close with an implicit move and ignores degenerate arcs', () => {
  expect(dash('M0 0h5v5h-5za5 5 0 0 1 0 0h8', [2, 3], -1)).toMatch(/M1 0L3 0M6 0L8 0$/);
});

it('checks density per subpath before growing the output buffer', () => {
  const outline: DashOutline = { matrix: identity, offset: 0, pattern: [1e-10, 1e-10], source: 'M0 0h1000' };
  const size = engine.memory.buffer.byteLength;

  expect(dashOutlines(engine, [outline])).toBe('dense');
  expect(engine.memory.buffer.byteLength).toBe(size);
});

it('uses one worker for a generated job, normalizes odd patterns and preserves a wholly unpainted result', async () => {
  const source =
    '<svg xmlns="http://www.w3.org/2000/svg"><line x2="4" stroke-dasharray="20 10" stroke-dashoffset="-5"/>' +
    '<line x2="300" stroke-dasharray="20 10"/><line x2="4" stroke-dasharray="0 4 1"/></svg>';
  const job = new DOMParser().parseFromString(await expandGeneratedScene(source), 'image/svg+xml').documentElement;

  expect(tryDashOutlines).toHaveBeenCalledTimes(1);
  expect(jest.mocked(tryDashOutlines).mock.calls[0][0].map(({ pattern }) => pattern)).toEqual([
    [20, 10],
    [20, 10],
    [1, 3, 1, 0, 4, 1],
  ]);
  expect(job.children[0].getAttribute('d')).toBe('');
  expect(job.children[1].getAttribute('d')?.match(/M/g)).toHaveLength(10);
  expect(job.children[2].getAttribute('d')).toBe('M0 0L1 0');
  jest.mocked(tryDashOutlines).mockResolvedValueOnce(null);
  expect(await expandGeneratedScene(source)).toBe(job.outerHTML);
});

it('skips solid jobs, stops on cancellation and never silently retries a density rejection', async () => {
  const root = new DOMParser().parseFromString(
    '<svg xmlns="http://www.w3.org/2000/svg"><line x2="300"/></svg>',
    'image/svg+xml',
  ).documentElement;

  expect(dashedJobScene(root)).toBe(root);
  expect(tryDashOutlines).not.toHaveBeenCalled();
  root.children[0].setAttribute('stroke-dasharray', '20 10');
  jest.mocked(tryDashOutlines).mockResolvedValueOnce('dense');
  await expect(dashedJobScene(root)).rejects.toThrow(TypeError);

  const controller = new AbortController();

  controller.abort();
  jest.mocked(tryDashOutlines).mockResolvedValueOnce(null);
  await expect(dashedJobScene(root, undefined, false, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(root.children[0].localName).toBe('line');
});

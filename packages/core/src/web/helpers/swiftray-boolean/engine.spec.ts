import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { loadBooleanEngine, type Operand, runBoolean } from './engine';

let api: Awaited<ReturnType<typeof loadBooleanEngine>>;
const rect = (x = 0): Operand => ({ d: 'M0 0h40v30H0Z', evenOdd: false, matrix: [1, 0, 0, 1, x, 0] });

beforeAll(async () => {
  const bytes = readFileSync(resolve(__dirname, '../../assets/assets/swiftray-boolean/swiftray-boolean.wasm'));

  api = await loadBooleanEngine(Uint8Array.from(bytes).buffer);
});

test.each([
  ['diff', 10, 1],
  ['union', 50, 1],
  ['intersect', 30, 1],
  ['xor', 50, 2],
] as const)('%s folds transformed relative shapes in document coordinates', (mode, width, count) => {
  const d = runBoolean(api, { mode, operands: [rect(), rect(10)] });
  const xs = [...d.matchAll(/[ML](-?[\d.]+)/g)].map((m) => Number(m[1]));

  expect(Math.max(...xs) - Math.min(...xs)).toBe(width);
  expect(d.match(/Z/g)).toHaveLength(count);
  for (const loop of d.split('Z').filter(Boolean)) expect(loop.endsWith('L' + loop.split('L')[0].slice(1))).toBe(true);
});

it('preserves winding and returns an actual empty result', () => {
  const ring = { ...rect(), d: 'M0 0h40v30H0ZM10 10h10v10h-10Z' };

  expect(runBoolean(api, { mode: 'diff', operands: [rect(), ring] })).toBe('');
  expect(runBoolean(api, { mode: 'diff', operands: [rect(), { ...ring, evenOdd: true }] })).toMatch(/^M[^M]+Z$/);
  expect(runBoolean(api, { mode: 'intersect', operands: [rect(), rect(80), rect()] })).toBe('');
});
it('retains cubic spans, including converted SVG arcs and smooth quadratic curves', () => {
  const d = runBoolean(api, {
    mode: 'union',
    operands: [rect(), { ...rect(70), d: 'M0 0Q5 -10 10 0T20 0A10 10 0 1 1 0 0Z' }],
  });

  expect(d.match(/M/g)).toHaveLength(2);
  expect(d).toContain('C');
  expect(d).not.toMatch(/NaN|Infinity/);
});
it('rejects nonfinite and degenerate input without returning the preceding path', () => {
  expect(() => runBoolean(api, { mode: 'diff', operands: [rect(), rect(Number.NaN)] })).toThrow();
  expect(() => runBoolean(api, { mode: 'union', operands: [rect(), { ...rect(), d: 'M1 1Z' }] })).toThrow();
});

it('loads the packaged Skia module and keeps the thin curved intersection', async () => {
  const bytes = readFileSync(resolve(__dirname, '../../assets/assets/swiftray-boolean/swiftray-curve-boolean.wasm'));
  const skia = await loadBooleanEngine(Uint8Array.from(bytes).buffer);
  const d = runBoolean(skia, {
    mode: 'intersect',
    operands: [
      { ...rect(), d: 'M100 200C220 199.98 380 199.98 500 200L500 400L100 400Z' },
      { ...rect(), d: 'M80 140h440v59.995h-440Z' },
    ],
  });

  expect(d.match(/C/g)).toHaveLength(1);
  expect(d.match(/L/g)).toHaveLength(1);
  expect(d).not.toMatch(/NaN|Infinity/);
});

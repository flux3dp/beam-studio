// Run with Node against the bundled planner or pass a Swiftray WASM build directory.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const assets = new URL('../../packages/core/src/web/assets/assets/svg-preprocessing/', import.meta.url);
const source = process.argv[2] || fileURLToPath(assets);
const { default: create } = await import(pathToFileURL(join(source, 'swiftray-svg.mjs')).href);
const wasm = await create({ wasmBinary: await readFile(join(source, 'swiftray-svg.wasm')) });
console.log('Swiftray WASM', wasm.UTF8ToString(wasm._version()));

// A 40 × 30 mm bed. Use the worker's vector settings without GA or loop compensation.
function plan(d, transform = '', dpmm = 10) {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
    <g transform="${transform}"><path fill="none" d="${d}"/></g>
  </svg>`;
  const bytes = new TextEncoder().encode(xml);
  const ptr = wasm._malloc(bytes.length);
  assert.ok(ptr);
  let output;
  try {
    wasm.HEAPU8.set(bytes, ptr);
    output = wasm._planLayer(ptr, bytes.length, 0, dpmm, 0, 20, 20, 8, 4000, 0, 0, 1, 0);
    assert.ok(output);
    const { moves, ok, sweeps } = JSON.parse(wasm.UTF8ToString(output));
    assert.equal(ok, true);
    assert.ok(!sweeps?.length);
    assert.ok(moves.every(Number.isFinite));
    // Compare every [cut flag, x mm, y mm] triplet, ignoring floating-point noise.
    return moves.map((value) => Number(value.toFixed(10)));
  } finally {
    if (output) wasm._free(output);
    wasm._free(ptr);
  }
}

test('a rounded outline closes once on all four exact bed edges', () => {
  assert.deepEqual(
    plan('M-.00005 -.00005H400.00005V300.00005H-.00005Z'),
    [0, 0, 0, 1, 40, 0, 1, 40, 30, 1, 0, 30, 1, 0, 0],
  );
});

test('rounding a translated outline separately retains its left edge and interior vertices', () => {
  assert.deepEqual(
    plan('M57.1234 110V270H177.12345V110Z', 'translate(-57.12345 -80)'),
    [0, 0, 3, 1, 0, 19, 1, 12, 19, 1, 12, 3, 1, 0, 3],
  );
});

test('the 0.001 pixel tolerance applies after placement and resolution scaling', () => {
  const transform = 'matrix(2 0 0 2 -2 0)';
  const edge = 'M.9996 5V65';
  assert.deepEqual(plan('M-.001 5V65'), [0, 0, 0.5, 1, 0, 6.5]);
  assert.deepEqual(plan(edge, transform, 10), [0, 0, 1, 1, 0, 13]);
  assert.deepEqual(plan(edge, transform, 20), []);
  assert.deepEqual(plan('M66.4398 10V60', 'matrix(1.2 0 0 1.2 -79.72778 0)'), [0, 0, 1.2, 1, 0, 7.2]);
  assert.deepEqual(plan('M5 -.00004H85', 'matrix(0 1 -1 0 400 0)'), [0, 40, 0.5, 1, 40, 8.5]);
});

test('restoring the edge leaves the following interior curves intact', () => {
  const tail = ' 5V65H90C140 120 190 15 200 50S220 85 330 90';
  const exact = plan('M0' + tail);
  assert.ok(exact.length > 12);
  assert.deepEqual(plan('M-.00005' + tail), exact);
});

test('nearby interior strokes stay inside on all four sides', () => {
  assert.deepEqual(plan('M.00005 5V65'), [0, 0.000005, 0.5, 1, 0.000005, 6.5]);
  assert.deepEqual(plan('M399.99995 5V65'), [0, 39.999995, 0.5, 1, 39.999995, 6.5]);
  assert.deepEqual(plan('M40 .00005H90'), [0, 4, 0.000005, 1, 9, 0.000005]);
  assert.deepEqual(plan('M40 299.99995H90'), [0, 4, 29.999995, 1, 9, 29.999995]);
});

test('real overshoots disappear and a path that exits and re-enters stays split', () => {
  assert.deepEqual(plan('M-.0011 5V65M400.0011 5V65M40 -.0011H90M40 300.0011H90'), []);
  assert.deepEqual(plan('M-20 10H420M20 -20V320'), [0, 0, 1, 1, 40, 1, 0, 2, 0, 1, 2, 30]);
  assert.deepEqual(plan('M-20 10H190V350H210V10H450'), [0, 0, 1, 1, 19, 1, 1, 19, 30, 0, 21, 30, 1, 21, 1, 1, 40, 1]);
});

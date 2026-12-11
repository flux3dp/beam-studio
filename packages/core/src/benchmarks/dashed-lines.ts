/** From the repo root:
 * TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node","esModuleInterop":true}' node -r ts-node/register/transpile-only packages/core/src/benchmarks/dashed-lines.ts
 */
import { performance } from 'node:perf_hooks';

import paper from 'paper';

import { readPaths, segmentPath } from '../web/app/svgedit/dashes/geometry';

const identity = new paper.Matrix();
const format = (n: number) => Math.round(n * 1e6) / 1e6;

// Competing implementation. Same SVG parser, one forward polygonal walk after adaptive flattening.
// Includes curve parsing, flattening, interval placement and construction of the SVG d string.
function flattened(d: string): string {
  const path = readPaths(d).firstChild as paper.Path;

  path.flatten(0.01);

  let left = 20;
  let paint = true;
  let move = true;
  const output: string[] = [];

  for (let i = 1; i < path.segments.length; i += 1) {
    const a = path.segments[i - 1].point;
    const b = path.segments[i].point;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const at = (s: number) => `${format(a.x + (dx * s) / length)} ${format(a.y + (dy * s) / length)}`;
    let along = 0;

    while (along < length) {
      const step = Math.min(left, length - along);
      const end = step === length - along ? length : along + step;

      if (paint) {
        if (move) output.push('M' + at(along));

        output.push('L' + at(end));
        move = false;
      }

      along = end;
      left -= step;

      if (!left) {
        paint = !paint;
        left = paint ? 20 : 10;
        move = paint;
      }
    }
  }

  return output.join('');
}

for (const nodes of [1000, 10000, 100000]) {
  const d =
    'M0 0' +
    Array.from({ length: nodes - 1 }, (_, i) => (i % 4 === 0 ? 'c1 2 2 -2 3 0' : `l3 ${i % 2 ? 1 : -1}`)).join('');

  for (const [name, convert] of [
    ['flatten', flattened],
    ['cubic', (input: string) => segmentPath(input, [20, 10], 0, identity)],
  ] as const) {
    convert(d);

    let bytes = 0;
    const samples = Array.from({ length: 5 }, () => {
      const start = performance.now();

      bytes = convert(d).length;

      return performance.now() - start;
    });
    const median = samples.sort((a, b) => a - b)[2];

    console.log(nodes, name, median.toFixed(1) + ' ms', bytes + ' bytes');
  }
}

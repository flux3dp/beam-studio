import { SVGPathData as SVG } from 'svg-pathdata';

import type { Operand } from './engine';
import { runPaperBoolean } from './paperEngine';

const operand = (d: string, x = 0): Operand => ({ d, evenOdd: false, matrix: [1, 0, 0, 1, x, 0] });
const circle =
  'M500,300C500,410.457,410.457,500,300,500C189.543,500,100,410.457,100,300C100,189.543,189.543,100,300,100C410.457,100,500,189.543,500,300Z';
const arc = 'M500 300a200 200 0 1 1 -400 0a200 200 0 1 1 400 0Z';

test.each([
  ['diff', 6],
  ['union', 8],
  ['intersect', 4],
  ['xor', 12],
] as const)('keeps split cubic handles and curved closures in %s', (mode, count) => {
  for (const d of [circle, arc]) {
    const result = runPaperBoolean({ mode, operands: [operand(d), operand(d, 215)] });

    expect(result.match(/C/g)).toHaveLength(count);
    expect(result).not.toMatch(/[LHV]/);
    for (const ring of result.split('Z').filter(Boolean)) {
      expect(ring.endsWith(' ' + ring.split('C')[0].slice(1))).toBe(true);
    }
  }
});

it('retains the small curved cap that polygon clipping erased', () => {
  const d = runPaperBoolean({
    mode: 'intersect',
    operands: [operand('M100 200C220 199.98 380 199.98 500 200L500 400L100 400Z'), operand('M80 140h440v59.995h-440Z')],
  });

  expect(d.match(/C/g)).toHaveLength(1);
  expect(d.match(/L/g)).toHaveLength(1);
  expect(d).toContain('199.995');
});

it('respects fill rules, transformed subpaths and empty results', () => {
  const rings = operand('M0 0h90v90h-90ZM10 10h70v70h-70Z', 10);
  const inside = operand('M35 35q10 10 20 0t20 0L50 50Z');

  expect(runPaperBoolean({ mode: 'intersect', operands: [{ ...rings, evenOdd: true }, inside] })).toBe('');

  const d = runPaperBoolean({ mode: 'intersect', operands: [rings, inside] });

  expect(new SVG(d).commands.filter((c) => c.type === SVG.CURVE_TO)).toHaveLength(2);
  expect(runPaperBoolean({ mode: 'diff', operands: [operand(circle), operand(circle)] })).toBe('');
});

it('can reuse the worker after a rejected operand', () => {
  expect(() => runPaperBoolean({ mode: 'union', operands: [operand(circle), operand('M0 0Z')] })).toThrow();

  const d = runPaperBoolean({ mode: 'union', operands: [operand(circle), operand(circle, 215), operand(circle, 430)] });

  expect(d.match(/M/g)).toHaveLength(1);
  expect(d).not.toContain('L');
});

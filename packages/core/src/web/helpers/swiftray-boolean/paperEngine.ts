import paper from 'paper';

import round from '../math/round';

import type { Operand, Request } from './engine';

const operations = { diff: 'subtract', intersect: 'intersect', union: 'unite', xor: 'exclude' } as const;

function paths(item: paper.PathItem): paper.Path[] {
  if (item instanceof paper.Path) return [item];

  if (item instanceof paper.CompoundPath) return item.children as paper.Path[];

  throw new Error('Unexpected boolean result');
}

// The legacy DOM importer in pathActions.ts rounds points and relative
// handles after applying the SVG transform. Do the same in a DOM-free worker.
function read({ d, evenOdd, matrix }: Operand) {
  const item = paper.PathItem.create(d);

  item.transform(new paper.Matrix(...matrix));
  item.fillRule = evenOdd ? 'evenodd' : 'nonzero';

  const contours = paths(item);

  if (!contours.length) throw new Error('Missing contour');

  for (const path of contours) {
    if (path.segments.length < 2) throw new Error('Incomplete contour');

    for (const segment of path.segments) {
      for (const point of [segment.point, segment.handleIn, segment.handleOut]) {
        point.set(round(point.x, 3), round(point.y, 3));
      }
    }
  }

  return item;
}

function point(p: paper.Point) {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) throw new Error('Invalid path coordinates');

  return Math.round(p.x * 1e5) / 1e5 + ' ' + Math.round(p.y * 1e5) / 1e5;
}

// Use the same explicit closing segment as the polygon worker. The editor
// expects the endpoint at the initial M before Z, including a curved closure.
function serialize(result: paper.PathItem) {
  const out: string[] = [];

  for (const path of paths(result)) {
    if (!path.segments.length) continue;

    if (!path.closed) throw new Error('Open boolean result');

    out.push('M' + point(path.firstSegment.point));
    for (const curve of path.curves) {
      if (curve.hasHandles()) {
        out.push(
          'C' +
            point(curve.point1.add(curve.handle1)) +
            ' ' +
            point(curve.point2.add(curve.handle2)) +
            ' ' +
            point(curve.point2),
        );
      } else {
        out.push('L' + point(curve.point2));
      }
    }
    out.push('Z');
  }

  return out.join('');
}

// Only used inside the dedicated worker. No editor project or SVG DOM is shared.
export function runPaperBoolean({ mode, operands }: Request): string {
  if (operands.length < 2 || (mode === 'diff' && operands.length !== 2)) throw new Error('Invalid operand count');

  if (!paper.project) paper.setup(new paper.Size(1, 1));

  try {
    let result: paper.PathItem = read(operands[0]);

    for (const operand of operands.slice(1)) {
      result = result[operations[mode]](read(operand), { insert: false });
    }

    return serialize(result);
  } finally {
    paper.project.clear();
  }
}

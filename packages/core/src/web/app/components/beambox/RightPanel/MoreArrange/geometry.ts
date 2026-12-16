import type { WorkareaBoundary } from '@core/app/svgedit/workarea';

type Axis = 'x' | 'y';
type Box = { height: number; width: number; x: number; y: number };
type Delta = { x: number; y: number };

export type Alignment = 'bottom_align' | 'center_align' | 'left_align' | 'middle_align' | 'right_align' | 'top_align';
export type Arrangement =
  | { align: Alignment; index: number; type: 'key' }
  | { anchor: number; margin: Delta; type: 'canvas' }
  | { axis: Axis; type: 'gap' };

export type Issue = 'outside' | 'unavailable' | { deficit: number };

const EPSILON = 1e-7;
const size = { x: 'width', y: 'height' } as const;

const alignments: Record<Alignment, [Axis, number]> = {
  bottom_align: ['y', 1],
  center_align: ['x', 0.5],
  left_align: ['x', 0],
  middle_align: ['y', 0.5],
  right_align: ['x', 1],
  top_align: ['y', 0],
};

/** All coordinates and margins are in SVG drawing units. Output order always follows the input. */
export const planArrangement = (boxes: Box[], bounds: WorkareaBoundary, action: Arrangement): Delta[] | Issue => {
  if (
    boxes.length < 2 ||
    boxes.some(
      ({ height, width, x, y }) =>
        ![height, width, x, y].every(Number.isFinite) || height < 0 || width < 0 || !(width || height),
    )
  ) {
    return 'unavailable';
  }

  const deltas = boxes.map(() => ({ x: 0, y: 0 }));

  if (action.type === 'gap') {
    if (boxes.length < 3) return 'unavailable';

    const { axis } = action;
    const items = boxes.map((box, index) => ({
      index,
      length: box[size[axis]],
      start: box[axis],
    }));

    items.sort((a, b) => a.start + a.length / 2 - (b.start + b.length / 2));

    const first = items[0];
    const last = items.at(-1)!;
    const space = last.start + last.length - first.start - items.reduce((sum, item) => sum + item.length, 0);

    if (space < -EPSILON) return { deficit: -space };

    const gap = space / (items.length - 1);
    let cursor = first.start + first.length + gap;

    for (const { index, length, start } of items.slice(1, -1)) {
      deltas[index][axis] = cursor - start;
      cursor += length + gap;
    }
  } else if (action.type === 'key') {
    const anchor = boxes[action.index];

    if (!anchor) return 'unavailable';

    const [axis, fraction] = alignments[action.align];
    const edge = (box: Box) => box[axis] + fraction * box[size[axis]];

    boxes.forEach((box, i) => {
      deltas[i][axis] = edge(anchor) - edge(box);
    });
  } else {
    const { anchor, margin } = action;

    if (
      !Number.isInteger(anchor) ||
      anchor < 0 ||
      anchor > 8 ||
      ![margin.x, margin.y].every((v) => Number.isFinite(v) && v >= 0)
    ) {
      return 'unavailable';
    }

    // Row-major 3 × 3 anchor. A centered axis always ignores its margin.
    for (const axis of ['x', 'y'] as const) {
      let start = Infinity;
      let end = -Infinity;

      for (const box of boxes) {
        start = Math.min(start, box[axis]);
        end = Math.max(end, box[axis] + box[size[axis]]);
      }

      const side = axis === 'x' ? anchor % 3 : Math.floor(anchor / 3);
      const min = axis === 'x' ? bounds.minX : bounds.minY;
      const max = axis === 'x' ? bounds.maxX : bounds.maxY;
      const offset = [min + margin[axis] - start, (max + min - start - end) / 2, max - margin[axis] - end][side];

      for (const delta of deltas) delta[axis] = offset;
    }
  }

  for (const [i, box] of boxes.entries()) {
    const d = deltas[i];

    if (Math.abs(d.x) < EPSILON) d.x = 0;

    if (Math.abs(d.y) < EPSILON) d.y = 0;

    const x = box.x + d.x;
    const y = box.y + d.y;

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < bounds.minX - EPSILON ||
      x + box.width > bounds.maxX + EPSILON ||
      y < bounds.minY - EPSILON ||
      y + box.height > bounds.maxY + EPSILON
    ) {
      return 'outside';
    }
  }

  return deltas;
};

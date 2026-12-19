import { contour, rect } from '../../Workshop/geometry';

import { snap } from './catalog';

const foot = 6;
const tenon = 5;
const finger = 5;

export function joints(stock: number, fit: number, height: number) {
  const slot = stock + fit;
  const edgeKey = (width: number) => snap(width * 0.32);

  function feet(x: number, y: number, w: number, d: number) {
    const span = foot + fit;

    return [-1, 1].flatMap((sign) => [
      rect(x - span / 2, y + (sign * (d - stock)) / 2 - slot / 2, span, slot),
      rect(x + (sign * (w - stock)) / 2 - slot / 2, y - span / 2, slot, span),
    ]);
  }

  // Through mortises for the wall pair BELOW a plate. Offset from the
  // centre to keep the wall feet of the next storey completely separate.
  function sockets(x: number, y: number, d: number, relief = 0) {
    const span = tenon + fit + relief;

    return [-1, 1].map((sign) => rect(x - span / 2, y + (sign * (d - stock)) / 2 - slot / 2, span, slot));
  }

  function cap(x: number, y: number, w: number, d: number) {
    return [-1, 1].flatMap((sign) => sockets(x + sign * edgeKey(w), y, d));
  }

  function wall(x: number, y: number, w: number, end: boolean, rise: number) {
    const base = y + height;
    const mid = x + w / 2;
    const key = edgeKey(w);
    const pitch = Math.atan2(rise, w / 2);
    const c = Math.cos(pitch);
    const s = Math.sin(pitch);
    let path = `M${x} ${y}`;

    if (end) {
      // Each sloping key uses the roof's own tangent and normal. On a
      // horizontal floor these reduce to a pair of rectangular tenons.
      for (const sign of [-1, 1]) {
        const cx = mid + sign * key;
        const cy = y - rise + key * Math.tan(pitch);

        path += `L${cx - (tenon * c) / 2} ${cy - (sign * tenon * s) / 2}l${sign * stock * s} ${-stock * c}l${tenon * c} ${sign * tenon * s}l${-sign * stock * s} ${stock * c}`;

        if (sign === -1 && rise) path += `L${mid} ${y - rise}`;
      }
    }

    path += `L${x + w} ${y}`;

    // The side blank extends through the thickness of both end walls.
    // Only its two fingers at each end project beyond the shoulder.
    const length = finger + (end ? fit : 0);
    const offset = end ? -stock : stock;

    for (const dir of [1, -1]) {
      for (const fraction of [0.25, 0.75]) {
        const center = dir === 1 ? y + height * fraction : base - height * fraction;

        path += `V${center - (dir * length) / 2}h${dir * offset}v${dir * length}h${-dir * offset}`;
      }

      if (dir === 1) path += `V${base}H${mid + foot / 2}v${stock}h-${foot}v-${stock}H${x}`;
    }

    return contour(path);
  }

  return { cap, edgeKey, feet, sockets, wall };
}

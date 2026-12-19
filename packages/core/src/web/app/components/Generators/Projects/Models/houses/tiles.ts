import type paper from 'paper';

import { contour, rect } from '../../Workshop/geometry';

// Keep a clear strip along each pair of mortises. The ridge and gutter
// are drawn in the direction of the slope instead of repeating a generic hatch.
export function tiles(
  art: paper.Path[],
  style: number,
  sign: number,
  length: number,
  depth: number,
  margin: number,
  sweep: number,
  fascia = 0,
) {
  const minX = sign < 0 ? 1 + sweep + fascia : 1;
  const maxX = length - 1 - (sign > 0 ? sweep + fascia : 0);
  const clear = depth - 2 * margin;

  if (style === 3) {
    return;
  }

  if (style === 6) {
    for (let i = 1; i < 4; i++) art.push(rect((length * i) / 4 - 0.25, margin, 0.5, clear));

    return;
  }

  if ([0, 2, 7].includes(style)) {
    const count = Math.max(2, Math.floor(clear / (style === 2 ? 3.2 : 4)));

    for (let i = 0; i <= count; i++) {
      const y = margin + (i * (clear - 0.75)) / count;

      art.push(rect(minX, y, maxX - minX, 0.6));

      if (style === 7 && i < count) {
        for (let x = minX + (i % 2 ? 2.2 : 4.4); x < maxX - 0.6; x += 4.4) {
          art.push(rect(x, y + 0.6, 0.38, (clear - 0.75) / count - 0.6));
        }
      }
    }

    const edge = sign > 0 ? length - 1 : 1;

    if (sweep) {
      art.push(
        contour(
          `M${edge} 1q${-sign * 2 * sweep} ${depth / 2 - 1} 0 ${depth - 2}h${-sign * 0.7}q${-sign * 2 * sweep} ${1 - depth / 2} 0 ${2 - depth}`,
        ),
      );
    } else if (style !== 7) {
      art.push(rect(sign > 0 ? length - 1.5 : 1, 1, 0.6, depth - 2));
    }

    return;
  }

  const count = Math.max(2, Math.floor(length / (style === 1 ? 4.2 : 5)));
  const spacing = (maxX - minX) / count;

  for (let i = 0; i < count; i++) {
    const x = minX + i * spacing;
    const phase = i % 2 ? 2.6 : 0;

    if (style === 1) {
      const n = Math.ceil(clear / 5.6);
      const pitch = clear / n;
      const scallops = (dy: number) => {
        const tooth = (p: number) => `q${-sign * 1.5} ${(dy * p) / 2} 0 ${dy * p}`;

        return phase ? tooth(pitch / 2) + tooth(pitch).repeat(n - 1) + tooth(pitch / 2) : tooth(pitch).repeat(n);
      };
      const centre = x + spacing / 2;

      art.push(contour(`M${centre} ${margin}${scallops(1)}h.6${scallops(-1)}`));

      // Short staggered joints run from each cusp to the previous course.
      if (sign > 0 ? i < count - 1 : i > 0) {
        const edge = sign > 0 ? centre + 0.6 : centre - spacing + 0.75;

        for (let j = phase ? 0.5 : 1; j < n; j++) art.push(rect(edge, margin + j * pitch - 0.16, spacing - 1.35, 0.32));
      }
    } else {
      art.push(rect(x, margin, 0.52, clear));
      for (let y = margin + phase + 2; y < depth - margin - 0.5; y += 7) {
        art.push(rect(x + 0.52, y, spacing - 0.52, 0.4));
      }
    }
  }
}

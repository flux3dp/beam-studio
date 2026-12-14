import paper from 'paper';

import { compound, fitInto } from '../../../dialogs/RecipeGenerator/builders/geometry';
import type { Builder } from '../types';

import { plan, rect } from './geometry';

const ratios = [1, 10, 20, 50, 100];

/** Every tick is centred on its exact physical position. Scale changes labels, never the printed length. */
export const ruler: Builder = ({ outline, values, workarea }) => {
  const { calibration, fraction, length, margin, origin, reading, scale, system, width, windowHeight } = values;
  const total = length + margin * 2;
  const ratio = ratios[scale];
  const band = system === 2 ? 11.5 : 11;
  const bottom = system === 2 ? width - band : width - 2;
  const mid = (band + bottom) / 2;
  const marks: paper.PathItem[] = [];
  const holes: paper.Path[] = [];

  if (reading && (windowHeight > bottom - band || length < 50)) return null;

  if (!reading && calibration && length < 130) return null;

  const label = (text: string, x: number, y: number, w: number, h = 2.7) => {
    const shape = compound(outline(text));

    if (!fitInto(shape, { height: h, width: w, x: x - w / 2, y: y - h / 2 })) return false;

    marks.push(shape);

    return true;
  };

  const edge = (imperial: boolean, lower: boolean) => {
    const divisions = imperial ? [8, 16, 32][fraction] : 10;
    const major = imperial ? 25.4 : 10;
    const step = major / divisions;
    const zero = origin === 2 ? length / 2 : origin === 1 ? length : 0;
    const y = (offset: number) => (lower ? width - offset : offset);
    const tick = (position: number, height: number) => {
      marks.push(rect(margin + position - 0.08, Math.min(y(1), y(1 + height)), 0.16, height));
    };

    // A non-integral last interval ends at the chosen length. Avoid overlapping a neighbouring graduation.
    const start = Math.ceil(-zero / step - 1e-8);
    const end = Math.floor((length - zero) / step + 1e-8);

    if (zero + start * step > 1e-7) tick(0, 5);

    if (length - (zero + end * step) > 1e-7) tick(length, 5);

    for (let i = start; i <= end; i++) {
      const pos = zero + i * step;

      if ((pos > 1e-7 && pos < 0.25) || (length - pos > 1e-7 && length - pos < 0.25)) continue;

      const whole = i % divisions === 0;
      const half = i % (divisions / 2) === 0;
      const quarter = imperial && i % (divisions / 4) === 0;

      tick(pos, whole ? 5 : half ? 3.8 : quarter ? 3 : 2);

      if (!whole) continue;

      const units = Math.abs(i / divisions) * (imperial ? 1 : 10) * ratio;
      const span = Math.min(major - 1, (margin + Math.min(pos, length - pos) - 0.6) * 2);

      if (!label(String(units), margin + pos, y(8.5), span)) return false;
    }

    return true;
  };

  if (!edge(system === 1, false) || (system === 2 && !edge(true, true))) return null;

  const units = ['mm', 'in', 'mm / in'][system];

  if (!label(`${units}  1:${ratio}`, margin + 10, mid, 20, 2.5)) return null;

  if (reading) {
    holes.push(rect(margin + 23, mid - windowHeight / 2, length - 26, windowHeight, 1.2));
  } else if (calibration) {
    const x = total - margin - 100;

    marks.push(rect(x, mid - 0.09, 100, 0.18), rect(x - 0.09, mid - 2, 0.18, 4), rect(x + 99.91, mid - 2, 0.18, 4));
  }

  const body = rect(0, 0, total, width, 1.8);

  const rotated = Boolean(
    workarea &&
      (total > workarea.width + 1e-7 || width > workarea.height + 1e-7) &&
      total <= workarea.height + 1e-7 &&
      width <= workarea.width + 1e-7,
  );

  if (rotated) {
    const pivot = new paper.Point(0, 0);
    const offset = new paper.Point(width, 0);

    for (const shape of [body, ...holes, ...marks]) {
      shape.rotate(90, pivot);
      shape.translate(offset);
    }
  }

  return plan([body], holes, marks, rotated);
};

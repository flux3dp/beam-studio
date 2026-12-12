import type { Form } from '../form';
import { parse } from '../form';
import { projects } from '../Keepsakes/catalog';
import { printSize } from '../Keepsakes/printSize';

/** Suggest a support, keeping the stand material and joint settings independent of the frame. */
export function frameStand(form?: Form) {
  const frame = projects.find(({ id }) => id === 'G15');

  if (!frame || !form) return;

  const { invalid, values } = parse(frame, form);

  if (invalid.size || !values.layout || !values.back) return;

  const { outerHeight, outerWidth } = printSize(values);
  const thickness = +(values.stock * (1 + values.back)).toFixed(2);
  const support = (size: number, min: number, max: number) =>
    String(Math.min(max, Math.max(min, Math.round(size * 0.6))));

  return {
    dimensions: {
      height: support(outerHeight, 70, 135),
      mode: '3',
      phone: String(thickness),
      width: support(outerWidth, 50, 150),
    },
    outerHeight,
    outerWidth,
    thickness,
  };
}

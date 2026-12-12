import paper from 'paper';

import { SCENE_PER_MM } from '../../../dialogs/RecipeGenerator/constants';
import type { Builder } from '../types';
import { label } from '../Workshop/workshop';

import { clock as dial } from './decor';

const hours = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const strokes: Record<string, string> = {
  I: 'M0 0H1.4V10H0Z',
  V: 'M0 0H1.5L3.5 7.5L5.5 0H7L4.2 10H2.8Z',
  X: 'M0 0H1.7L3.5 3.6L5.3 0H7L4.4 5L7 10H5.3L3.5 6.4L1.7 10H0L2.6 5Z',
};

function roman(text: string, height: number) {
  const result = new paper.CompoundPath({ insert: false });
  let x = 0;

  for (const letter of text) {
    const stroke = new paper.Path({ insert: false, pathData: strokes[letter] });

    stroke.translate(new paper.Point(x, 0));
    x += stroke.bounds.width + 1.6;
    result.addChild(stroke);
  }

  result.scale(height / 10);

  return result;
}

export const clock: Builder = (input) => {
  const { diameter, hand, hardware, inset, length, marks, minutes, nut, shaft, stock, thread } = input.values;
  const r = diameter / 2;

  if (hardware && (thread + 1e-6 < stock + nut || hand > r)) return null;

  const result = dial(input);

  if (!result) return null;

  // The first two batons straddle noon. Each subsequent fifth position is an hour.
  if (minutes) result.engrave = result.engrave.filter((_, i) => i < 2 || (i - 1) % 5 === 0);

  if (!marks) return result;

  const available = r - length - inset;
  const height = Math.min(18, available * 0.16, (available - shaft / 2 - 2) / 2);
  const orbit = available - height - 1;

  if (height < 2) return null;

  for (let i = 0; i < 12; i += marks === 1 ? 3 : 1) {
    const angle = (i * Math.PI) / 6;
    const glyph = marks === 3 ? roman(hours[i], height) : label(String(i || 12), 0, 0, height);

    glyph.position = new paper.Point(r + Math.sin(angle) * orbit, r - Math.cos(angle) * orbit);
    glyph.scale(SCENE_PER_MM, new paper.Point(0, 0));
    result.engrave.push(glyph.pathData);
  }

  return result;
};

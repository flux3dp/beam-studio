import paper from 'paper';

import { part } from '../parts';
import type { Builder } from '../types';

import { contour, gap, plan, rect } from './geometry';
import { phoneStand } from './storage';
import { dims, standCheck } from './validation';

export const stand: Builder = (input) => {
  const result = input.values.mode ? crossStand(input) : phoneStand(input);

  if (!result) return null;

  return {
    ...result,
    parts: result.parts?.map((piece) => ({ ...piece, color: '#47c4bd', opacity: 0.85 })),
  };
};

// A right-angle cross joint. In side view the back and shelf each touch the table at the lower corner of one end.
const crossStand: Builder = ({ values: v }) => {
  if (standCheck(v)) return null;

  const { fit, height, mode, phone, stock, width } = v;
  const { behind, front, notch, rad, seat, shelf, slot, tilt } = dims(v);
  const radius = Math.min(width * 0.14, height * 0.16);
  const crown =
    mode === 2
      ? `L${radius} 0H${width - radius}L${width} ${radius}`
      : `Q0 0 ${radius} 0H${width - radius}Q${width} 0 ${width} ${radius}`;
  const back = contour(`M0 ${height}V${radius}${crown}V${height}`);
  const opening = rect((width - shelf - fit) / 2, height - seat - slot / 2, shelf + fit, slot);
  const length = behind + front;
  const half = (shelf - notch) / 2;
  const cable = notch ? `H${shelf - half}v-${phone + 3}h-${notch}v${phone + 3}` : '';
  const ledge = contour(`M0 0H${shelf}V${length}${cable}H0`);

  ledge.translate(new paper.Point(width + gap, 0));

  const pose = (along: number, forward: number): [number, number, number] => [
    0,
    along * Math.cos(rad) - forward * Math.sin(rad),
    along * Math.sin(rad) + forward * Math.cos(rad),
  ];

  return {
    ...plan([back, ledge], [opening]),
    parts: [
      part('Back', [0, 1], stock, pose(height / 2, stock / 2), [Math.sin(rad / 2), 0, 0, Math.cos(rad / 2)]),
      part('Shelf', [2], stock, pose(seat, (front - behind) / 2), [-Math.sin(tilt / 2), 0, 0, Math.cos(tilt / 2)]),
    ],
  };
};

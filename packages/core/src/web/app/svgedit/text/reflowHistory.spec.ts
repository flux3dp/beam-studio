import type { ChangeElementCommand } from '../history/history';

import { recordReflow } from './reflowHistory';

it('uses the final geometry after wrap instead of an intermediate resize position', () => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  text.setAttribute('x', '12');
  text.setAttribute('transform', 'rotate(30 40 50)');

  const capture = recordReflow(text);
  const command = { newValues: { x: '18' }, oldValues: { x: '12' } } as unknown as ChangeElementCommand;

  text.setAttribute('x', '20');
  text.setAttribute('transform', 'rotate(30 60 55)');
  capture(command);
  expect(command.oldValues).toEqual({ transform: 'rotate(30 40 50)', x: '12' });
  expect(command.newValues).toEqual({ transform: 'rotate(30 60 55)', x: '20' });
});

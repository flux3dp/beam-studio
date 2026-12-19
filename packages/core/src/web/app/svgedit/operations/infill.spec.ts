jest.mock('../history/utils/handleHistoryActionOptions', () => ({ handleHistoryActionOptions: jest.fn() }));

import { changeInfill, getPaint } from './infill';

beforeEach(() => {
  window.svgedit.transformlist = { getTransformList: jest.fn(), removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
});

it('keeps a sibling dashed and restores inline paint and inheritance on undo', () => {
  document.body.innerHTML =
    '<svg><g stroke-dasharray="10 20"><g><rect style="fill:none;stroke:#333;stroke-width:3"/></g><circle/></g></svg>';

  const elem = document.querySelector('rect')!;
  const before = elem.outerHTML;
  const cmd = changeInfill(elem, getPaint(elem, 'stroke')!, true)!;

  expect(getPaint(elem, 'fill')).not.toBe('none');
  expect(elem.style.strokeWidth).toBe('3');
  expect(elem.getAttribute('stroke-dasharray')).toBe('none');
  expect(document.querySelector('circle')!.hasAttribute('stroke-dasharray')).toBe(false);
  cmd.unapply(null);
  expect(elem.outerHTML).toBe(before);
  cmd.apply(null);
  expect(elem.getAttribute('stroke-dasharray')).toBe('none');
});

it('removes only conflicting inline properties when disabling infill', () => {
  document.body.innerHTML = '<svg><rect style="fill:red;stroke:blue;fill-opacity:1;opacity:0.5"/></svg>';

  const elem = document.querySelector('rect')!;

  changeInfill(elem, 'red', false);
  expect(getPaint(elem, 'fill')).toBe('none');
  expect(getPaint(elem, 'stroke')).toBe('red');
  expect(getPaint(elem, 'fill-opacity')).toBe('0');
  expect(elem.style.opacity).toBe('0.5');
});

it('restores an outline hidden by width and opacity, including inline declarations and undo', () => {
  document.body.innerHTML =
    '<svg><rect fill="red" stroke-opacity="0" style="stroke-width:0;stroke-linejoin:round"/></svg>';

  const elem = document.querySelector('rect')!;
  const before = elem.outerHTML;
  const command = changeInfill(elem, 'red', false)!;

  expect(getPaint(elem, 'stroke-width')).toBe('1');
  expect(getPaint(elem, 'stroke-opacity')).toBe('1');
  expect(elem.style.strokeLinejoin).toBe('round');
  command.unapply(null);
  expect(elem.outerHTML).toBe(before);
  command.apply(null);
  expect(getPaint(elem, 'stroke-width')).toBe('1');
});

jest.mock('./utils/handleHistoryActionOptions', () => ({ handleHistoryActionOptions: jest.fn() }));

import changeAttribute, { changeElementsAttribute } from './changeAttribute';

it('retains a shared attribute when the first selected object already has it', () => {
  const first = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  const second = first.cloneNode() as SVGTextElement;
  const attrs = { 'font-size': '300' };

  first.setAttribute('font-size', '300');
  second.setAttribute('font-size', '200');
  expect(changeAttribute(first, attrs)).toBeNull();

  const command = changeElementsAttribute([first, second], attrs);

  expect(command.elements()).toEqual([second]);
  expect(second.getAttribute('font-size')).toBe('300');
});

const mockAddCommand = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('../textactions', () => ({ setFontSize: jest.fn() }));
jest.mock('../../selection', () => ({}));
jest.mock('../../transform/rotation', () => ({}));
jest.mock('../../history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommand(...args),
}));
jest.mock('./curText', () => ({ getCurText: () => ({}) }));
jest.mock('./renderText', () => ({
  renderText: (elem: SVGTextElement) => {
    elem.setAttribute('x', '11');
    elem.setAttribute('y', '12');
    elem.setAttribute('transform', 'rotate(30 21 22)');
  },
}));

import { setFontSize } from './setters';

it('records the baseline and rotation pivot changed by text layout', () => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
  text.textContent = 'ABC';
  text.setAttribute('x', '1');
  text.setAttribute('y', '2');
  text.setAttribute('transform', 'rotate(30 3 4)');
  text.setAttribute('font-size', '200');
  setFontSize(300, [text]);

  const [command] = mockAddCommand.mock.calls[0];
  const geometry = () => ['font-size', 'x', 'y', 'transform'].map((key) => text.getAttribute(key));

  command.unapply();
  expect(geometry()).toEqual(['200', '1', '2', 'rotate(30 3 4)']);
  command.apply();
  expect(geometry()).toEqual(['300', '11', '12', 'rotate(30 21 22)']);
});

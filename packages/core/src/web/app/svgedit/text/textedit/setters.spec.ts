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
    if (elem.hasAttribute('data-fit-text-align') && elem.getAttribute('data-fit-text-align') === 'middle') return;

    elem.setAttribute('x', '11');
    elem.setAttribute('y', '12');
    elem.setAttribute('transform', 'rotate(30 21 22)');
  },
}));

import { setFitTextAlign, setFontSize } from './setters';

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

it('records alignment and the corresponding rotation pivot together', () => {
  mockAddCommand.mockClear();

  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
  text.setAttribute('data-fit-text-align', 'middle');
  text.setAttribute('data-fit-text-size', '400');
  text.setAttribute('x', '240');
  text.setAttribute('transform', 'rotate(30 240 20)');
  setFitTextAlign(text, 'start');

  const [command] = mockAddCommand.mock.calls[0];

  command.unapply();
  expect(text.getAttribute('data-fit-text-align')).toBe('middle');
  expect(text.getAttribute('transform')).toBe('rotate(30 240 20)');
  command.apply();
  expect(text.getAttribute('data-fit-text-align')).toBe('start');
  expect(text.getAttribute('transform')).toBe('rotate(30 21 22)');
});

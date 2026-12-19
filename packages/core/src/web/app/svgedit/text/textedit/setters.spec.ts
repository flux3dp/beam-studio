const mockAddCommand = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (svg: unknown) => void) => cb({ Editor: { updateContextPanel: jest.fn() } }),
}));
jest.mock('../textactions', () => ({ setFontSize: jest.fn(), setIsVertical: jest.fn() }));
jest.mock('../../selection', () => ({}));
jest.mock('../../transform/rotation', () => ({ getRotationAngle: () => 0, setRotationAngle: jest.fn() }));
jest.mock('../../history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddCommand(...args),
}));
jest.mock('./curText', () => ({ getCurText: () => ({}) }));
jest.mock('./renderText', () => ({
  renderText: (elem: SVGTextElement) => {
    if (elem.hasAttribute('data-fit-text')) return;

    if (elem.hasAttribute('data-fit-text-align') && elem.getAttribute('data-fit-text-align') === 'middle') return;

    elem.setAttribute('x', '11');
    elem.setAttribute('y', '12');
    elem.setAttribute('transform', 'rotate(30 21 22)');
  },
}));

import { setFitTextAlign, setFontSize, setIsVertical } from './setters';

beforeEach(() => jest.clearAllMocks());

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

it.each(['start', 'end'] as const)('preserves the box center after vertical %s alignment', (align) => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  window.svgedit.transformlist = { getTransformList: jest.fn(), removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: jest.fn(() => 0) };
  text.textContent = 'ABC';
  text.setAttribute('data-fit-text', '1');
  text.setAttribute('data-fit-text-align', 'middle');
  text.setAttribute('data-fit-text-size', '400');
  text.setAttribute('x', '240');
  setIsVertical(true, [text]);
  setFitTextAlign(text, align);
  expect(text).toHaveAttribute('x', '240');
  setIsVertical(false, [text]);
  expect(text).toHaveAttribute('x', align === 'start' ? '40' : '440');

  const [toggle] = mockAddCommand.mock.calls.at(-1)!;

  toggle.unapply();
  expect(text).toHaveAttribute('x', '240');
  expect(text).toHaveAttribute('data-verti', 'true');
  toggle.apply();
  setFitTextAlign(text, 'middle');
  expect(text).toHaveAttribute('x', '240');
});

it('aligns multiple text boxes in one operation and restores their distinct baselines on undo', () => {
  window.svgedit.transformlist = { getTransformList: jest.fn(), removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: jest.fn(() => 0) };

  const boxes = [100, 200].map((size) => {
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

    text.setAttribute('data-fit-text', '1');
    text.setAttribute('data-fit-text-size', String(size));
    text.setAttribute('data-fit-text-align', 'middle');
    text.setAttribute('x', '120');

    return text;
  });

  setFitTextAlign(boxes, 'start');
  expect(mockAddCommand).toHaveBeenCalledTimes(1);
  expect(boxes.map((el) => el.getAttribute('x'))).toEqual(['70', '20']);

  const [command] = mockAddCommand.mock.calls[0];

  command.unapply();
  expect(boxes.map((el) => el.getAttribute('data-fit-text-align'))).toEqual(['middle', 'middle']);
  expect(boxes.map((el) => el.getAttribute('x'))).toEqual(['120', '120']);
  command.apply();
  expect(boxes.map((el) => el.getAttribute('data-fit-text-align'))).toEqual(['start', 'start']);
});

it('applies font size to all lines and restores local overrides with one undo', () => {
  const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');

  window.svgedit.transformlist = { getTransformList: jest.fn(), removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: jest.fn(() => 0) };
  text.setAttribute('font-size', '200');
  text.innerHTML = '<tspan>First</tspan><tspan font-size="275" style="font-size: 250px; fill: red">Next</tspan>';

  const span = text.lastElementChild!;

  setFontSize(120, [text]);
  expect(text).toHaveAttribute('font-size', '120');
  expect(span).not.toHaveAttribute('font-size');
  expect(span).toHaveStyle({ fill: 'red' });
  expect(span.getAttribute('style')).not.toContain('font-size');
  expect(mockAddCommand).toHaveBeenCalledTimes(1);

  const [command] = mockAddCommand.mock.calls[0];

  command.unapply();
  expect(text).toHaveAttribute('font-size', '200');
  expect(span).toHaveAttribute('font-size', '275');
  expect(span).toHaveStyle({ fontSize: '250px' });
  command.apply();
  expect(text).toHaveAttribute('font-size', '120');
  expect(span).not.toHaveAttribute('font-size');
  expect(span.getAttribute('style')).not.toContain('font-size');
});

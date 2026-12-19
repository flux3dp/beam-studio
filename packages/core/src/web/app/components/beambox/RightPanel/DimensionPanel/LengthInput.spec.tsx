import React, { use } from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useScreenStore } from '@core/app/stores/screenStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { setStorage } from '@core/app/stores/storageStore';

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';

import DimensionPanel from './DimensionPanel';

jest.unmock('@core/app/widgets/UnitInput');
jest.mock('../ObjectPanelItem');
jest.mock('@core/app/svgedit/selector', () => ({}));
jest.mock('@core/app/svgedit/transform/rotation', () => ({}));
jest.mock('@core/app/svgedit/text/fitText', () => ({}));
jest.mock('./ShapeTransform', () => () => null);
jest.mock('./FlipButtons', () => () => null);
jest.mock('./Rotation', () => () => null);
jest.mock('@core/app/svgedit/text/textedit', () => ({ isFitText: () => false }));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({}));
jest.mock('@core/app/svgedit/history/HistoryCommandFactory', () => ({
  createBatchCommand: () => ({ addSubCommand: jest.fn(), isEmpty: () => false }),
}));

const mockPosition = jest.fn();
const mockSize = jest.fn();
const mockAddHistory = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (fn) =>
    fn({
      Canvas: {
        changeSelectedAttribute: (...args: unknown[]) => mockPosition(...args),
        changeSelectedAttributeNoUndo: (...args: unknown[]) => mockSize(...args),
      },
    }),
}));

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: unknown[]) => mockAddHistory(...args),
  beginUndoableChange: jest.fn(),
  finishUndoableChange: () => ({ isEmpty: () => false }),
}));

const rect = () => document.createElementNS('http://www.w3.org/2000/svg', 'rect');
const field = (name: string) => screen.getByRole<HTMLInputElement>('spinbutton', { name });

const start = (isRatioFixed = false, type: 'ellipse' | 'line' | 'rect' = 'rect') => {
  const sizes = {
    cx: 0,
    cy: 0,
    height: 300,
    isRatioFixed,
    rx: 200,
    ry: 150,
    width: 400,
    x: 0,
    x1: 0,
    x2: 400,
    y: 0,
    y1: 0,
    y2: 300,
  };
  const element = document.createElementNS('http://www.w3.org/2000/svg', type);

  useSelectedElementStore.setState({ selectedElement: element });

  function Panel() {
    const ctx = use(ObjectPanelContext);
    const selected = useSelectedElementStore((state) => state.selectedElement);

    return (
      <ObjectPanelContext
        value={{
          ...ctx,
          getDimensionValues: (response) => {
            response.dimensionValues = sizes;
          },
          updateDimensionValues: (values) => Object.assign(sizes, values),
        }}
      >
        <DimensionPanel elem={selected as SVGElement} />
      </ObjectPanelContext>
    );
  }

  render(<Panel />);

  return sizes;
};

const edit = (input: HTMLInputElement, value: string) => {
  act(() => input.focus());
  fireEvent.change(input, { target: { value } });
};

beforeEach(() => {
  jest.clearAllMocks();
  setStorage('default-units', 'mm');
  useScreenStore.setState({ isMobile: false });
});

test('W previews the result and commits once on Enter or Tab, preserving H when unlocked', () => {
  const sizes = start();
  const width = field('Width');

  edit(width, '2in');
  expect(width).toHaveValue('2in');
  expect(mockSize).not.toHaveBeenCalled();
  fireEvent.keyDown(width, { key: 'Enter' });
  expect(width).toHaveValue('50.80');
  act(() => width.blur());
  expect(mockAddHistory).toHaveBeenCalledTimes(1);

  edit(width, '2in+3mm');
  expect(width).toHaveAccessibleDescription('Width = 53.80 mm');
  expect(width).toHaveValue('2in+3mm');
  expect(sizes.width).toBe(508);
  act(() => field('Height').focus());
  expect(width).toHaveValue('53.80');
  expect(sizes).toMatchObject({ height: 300, width: 538 });
  expect(mockAddHistory).toHaveBeenCalledTimes(2);
});

test('X and Y accept mm, in, signed values and zero in inch display', () => {
  setStorage('default-units', 'inches');

  const sizes = start();
  const x = field('X position');
  const y = field('Y position');

  edit(x, '25.4mm');
  act(() => x.blur());
  expect(x).toHaveValue('1.0000');
  expect(sizes.x).toBe(254);
  edit(x, '1in/2');
  fireEvent.keyDown(x, { key: 'Enter' });
  expect(x).toHaveValue('0.5000');
  expect(sizes.x).toBe(127);
  edit(y, '-1cm');
  act(() => y.blur());
  expect(sizes.y).toBe(-100);
  edit(y, '0mm');
  act(() => y.blur());
  expect(sizes.y).toBe(0);
  expect(mockPosition).toHaveBeenCalledTimes(4);
});

test('ratio lock still batches both axes for lengths and ordinary arithmetic', () => {
  const sizes = start(true);
  const width = field('Width');

  edit(width, '2in');
  act(() => width.blur());
  expect(sizes).toMatchObject({ height: 381, width: 508 });
  edit(width, '50+3');
  act(() => width.blur());
  expect(sizes.height).toBeCloseTo(397.5, 10);
  expect(sizes.width).toBe(530);
  expect(field('Height')).toHaveValue('39.75');
  expect(mockAddHistory).toHaveBeenCalledTimes(2);
});

test.each(['5inm', '1cm*2cm', '2in/0', '0mm', '-2cm'])(
  'invalid H %s remains editable on Enter and reverts on blur',
  (value) => {
    start();

    const input = field('Height');

    edit(input, value);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveFocus();
    expect(input).toHaveValue(value);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/Invalid length|greater than zero/);

    if (value === '5inm') expect([input.selectionStart, input.selectionEnd]).toEqual([1, 4]);

    act(() => field('X position').focus());
    expect(input).toHaveValue('30.00');
    expect(input).toHaveAccessibleDescription(/Invalid length|greater than zero/);
    expect(mockSize).not.toHaveBeenCalled();
    expect(mockAddHistory).not.toHaveBeenCalled();
  },
);

test('Escape cancels a valid draft without trapping focus or swallowing a later edit', () => {
  start();

  const width = field('Width');

  edit(width, '2in');
  fireEvent.keyDown(width, { isComposing: true, key: 'Enter' });
  expect(width).toHaveValue('2in');
  fireEvent.keyDown(width, { key: 'Escape' });
  expect(width).toHaveValue('40.00');
  expect(mockSize).not.toHaveBeenCalled();
  edit(width, '2in');
  act(() => width.blur());
  expect(mockSize).toHaveBeenCalledTimes(1);
  expect(width).toHaveValue('50.80');
});

test('an invalid draft can be corrected without moving focus or committing the rejected input', () => {
  start();

  const width = field('Width');

  edit(width, '2inm');
  fireEvent.keyDown(width, { key: 'Enter' });
  edit(width, '2in');
  fireEvent.keyDown(width, { key: 'Enter' });
  expect(width).toHaveValue('50.80');
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
});

test('a unit change while editing never reinterprets an inch draft as millimetres', () => {
  setStorage('default-units', 'inches');
  start();
  edit(field('Width'), '1+2');
  setStorage('default-units', 'mm');
  act(() => field('Height').focus());
  expect(mockSize).not.toHaveBeenCalled();
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('selection changes that blur a dirty field never apply it to either object', () => {
  start();
  edit(field('Width'), '2in');
  act(() => useSelectedElementStore.setState({ selectedElement: rect() }));
  expect(field('Width')).toHaveValue('40.00');
  expect(mockSize).not.toHaveBeenCalled();
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('ellipse W and H convert the displayed diameters before halving once, leaving the centre untouched', () => {
  const sizes = start(false, 'ellipse');
  const width = field('Width');
  const height = field('Height');

  expect(width).toHaveValue('40.00');
  expect(height).toHaveValue('30.00');
  edit(width, '2in');
  expect(width).toHaveAccessibleDescription('Width = 50.80 mm');
  fireEvent.keyDown(width, { key: 'Enter' });
  edit(height, '1cm+2mm');
  act(() => height.blur());
  expect(width).toHaveValue('50.80');
  expect(height).toHaveValue('12.00');
  expect(sizes).toMatchObject({ cx: 0, cy: 0, rx: 254, ry: 60 });
  expect(mockSize).toHaveBeenNthCalledWith(1, 'rx', 254, expect.any(Array));
  expect(mockSize).toHaveBeenNthCalledWith(2, 'ry', 60, expect.any(Array));
  expect(mockAddHistory).toHaveBeenCalledTimes(2);

  edit(width, '5inm');
  act(() => width.blur());
  edit(height, '0mm');
  act(() => height.blur());
  expect(mockSize).toHaveBeenCalledTimes(2);
  expect(mockAddHistory).toHaveBeenCalledTimes(2);
});

test.each([
  ['10', 'ArrowUp', 110],
  ['1in + 1mm', 'ArrowDown', 254],
] as const)('steps from the pending length %s and commits only once', (draft, key, expected) => {
  const sizes = start();
  const input = field('Width');

  edit(input, draft);
  fireEvent.keyDown(input, { key });
  act(() => input.blur());

  expect(sizes.width).toBeCloseTo(expected);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
});

test('a locked ellipse batches both radii into one size change', () => {
  const sizes = start(true, 'ellipse');
  const width = field('Width');

  edit(width, '2in');
  act(() => width.blur());
  expect(sizes).toMatchObject({ rx: 254, ry: 190.5 });
  expect(field('Height')).toHaveValue('38.10');
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
});

test.each([
  ['ellipse', 'Center X', 'cx', '1in+3mm', 284],
  ['ellipse', 'Center Y', 'cy', '2cm', 200],
  ['line', 'Start point X', 'x1', '-1in', -254],
  ['line', 'Start point Y', 'y1', '1cm/2', 50],
  ['line', 'End point X', 'x2', '0mm', 0],
  ['line', 'End point Y', 'y2', '1in+2mm', 274],
] as const)(
  '%s %s accepts explicit units and rejects bad suffixes without changing other coordinates',
  (type, label, key, expression, value) => {
    const sizes = start(false, type);
    const before = { ...sizes };
    const input = field(label);

    edit(input, expression);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue((value / 10).toFixed(2));
    expect(sizes).toEqual({ ...before, [key]: value });
    expect(mockPosition).toHaveBeenCalledWith(key, value, expect.any(Array));
    edit(input, '5inm');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    act(() => input.blur());
    expect(input).toHaveValue((value / 10).toFixed(2));
    expect(mockPosition).toHaveBeenCalledTimes(1);
    expect(mockSize).not.toHaveBeenCalled();
  },
);

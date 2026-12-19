import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useStorageStore } from '@core/app/stores/storageStore';
import { useScreenStore } from '@core/app/stores/screenStore';
import i18n from '@core/helpers/i18n';

const mockAlert = jest.fn();
const mockHistory = jest.fn();
const mockChanged = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({ checkVector: jest.fn() }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({}));
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockAlert(...args) }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb) =>
    cb({
      Canvas: {
        addCommandToHistory: (...args) => mockHistory(...args),
        calcElemFilledInfo: (elem: Element) => ({ isAnyFilled: elem.getAttribute('fill') === 'red' }),
        call: (...args) => mockChanged(...args),
      },
    }),
}));

import DashOptions from './DashOptions';

const t = i18n.lang.beambox.right_panel.object_panel.option_panel;
const make = (tag: string, attrs: Record<string, string> = {}) => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', tag);

  Object.entries(attrs).forEach(([key, value]) => elem.setAttribute(key, value));

  return elem;
};
const mount = (elems: Element[]) => render(<DashOptions elems={elems} infill={<span>{t.fill}</span>} />);
const toggle = () => screen.getByRole('switch', { name: t.dash.title });

beforeEach(() => {
  jest.clearAllMocks();
  useScreenStore.setState({ isMobile: false });
});

test.each([false, true])(
  'on mobile=%s Infill precedes dashes and enabling expands numeric controls',
  async (isMobile) => {
    useScreenStore.setState({ isMobile });

    const elem = make('line');

    mount([elem]);
    expect(screen.getByText(t.fill).compareDocumentPosition(toggle()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByLabelText(t.dash.length)).toBeNull();
    await act(async () => fireEvent.click(toggle()));
    expect(elem.getAttribute('stroke-dasharray')).toBe('20 10');
    expect(screen.getByLabelText(t.dash.length)).toHaveValue('2');
    expect(screen.getByLabelText(t.dash.gap)).toHaveValue('1');
    expect(mockHistory).toHaveBeenCalledTimes(1);
    fireEvent.mouseDown(screen.getByRole('combobox'));
    await act(async () => fireEvent.click(screen.getByText(t.dash.dotted)));
    expect(elem.getAttribute('stroke-dasharray')).toBe('1 10');
    await act(async () => fireEvent.click(toggle()));
    expect(elem.hasAttribute('stroke-dasharray')).toBe(false);
    expect(screen.queryByRole('combobox')).toBeNull();
  },
);
test('enabling dashes transfers fill to stroke in the same undo step for a mixed selection', async () => {
  const a = make('rect', { fill: 'red', 'fill-opacity': '0.8', stroke: 'none' });
  const b = make('rect', { stroke: 'blue' });

  mount([a, b]);
  expect(toggle()).toBeEnabled();
  await act(async () => fireEvent.click(toggle()));
  expect(a).toHaveAttribute('fill', 'none');
  expect(a).toHaveAttribute('stroke', 'red');
  expect(b).toHaveAttribute('stroke', 'blue');
  expect(mockHistory).toHaveBeenCalledTimes(1);

  const command = mockHistory.mock.calls[0][0];

  window.svgedit.transformlist = { getTransformList: () => null, removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
  await act(async () => command.unapply());
  expect(a).toHaveAttribute('fill', 'red');
  expect(a).toHaveAttribute('fill-opacity', '0.8');
  expect(a).toHaveAttribute('stroke', 'none');
  expect(b).not.toHaveAttribute('stroke-dasharray');
  await act(async () => command.apply());
  expect(a).toHaveAttribute('stroke-dasharray', '20 10');
  expect(a).toHaveAttribute('fill-opacity', '0');
});
test('mixed enable state uses one command and clearing removes both attributes', async () => {
  const a = make('rect', { 'stroke-dasharray': '2 3', 'stroke-dashoffset': '-1' });

  mount([a, make('rect')]);

  const mixed = screen.getByRole('checkbox', { name: t.dash.title });

  expect(mixed).toBePartiallyChecked();
  await act(async () => fireEvent.click(mixed));
  expect(mockHistory).toHaveBeenCalledTimes(1);
  expect(a.hasAttribute('stroke-dashoffset')).toBe(false);
  expect(mockHistory.mock.calls[0][0].elements()).toEqual([a]);
});
test('editing one mixed dimension preserves each pattern tail and offset', async () => {
  const a = make('rect', { 'stroke-dasharray': '2 4', 'stroke-dashoffset': '-1' });
  const b = make('rect', { 'stroke-dasharray': '5 3 1 2' });

  mount([a, b]);
  await act(async () => fireEvent.change(screen.getByLabelText(t.dash.length + ' 1'), { target: { value: '1.25' } }));
  expect(a.getAttribute('stroke-dasharray')).toBe('12.5 4');
  expect(b.getAttribute('stroke-dasharray')).toBe('12.5 3 1 2');
  expect(a.getAttribute('stroke-dashoffset')).toBe('-1');

  const command = mockHistory.mock.calls[0][0];

  expect(new Set(command.elements())).toEqual(new Set([a, b]));
  window.svgedit.transformlist = { getTransformList: () => null, removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
  await act(async () => command.unapply());
  expect(a.getAttribute('stroke-dasharray')).toBe('2 4');
  expect(b.getAttribute('stroke-dasharray')).toBe('5 3 1 2');
  await act(async () => command.apply());
  expect(b.getAttribute('stroke-dasharray')).toBe('12.5 3 1 2');
  expect(mockHistory).toHaveBeenCalledTimes(1);
});
test.each([
  [1000, 0],
  [1001, 1],
])('warns once for paths with %i endpoints excluding closepath', async (nodes, warnings) => {
  const paths = [make('path'), make('path')];

  for (const path of paths) {
    Object.defineProperty(path, 'pathSegList', {
      value: {
        getItem: (i: number) => ({ pathSegType: i === nodes ? 1 : i === 0 ? 2 : 4 }),
        numberOfItems: nodes + 1,
      },
    });
  }
  mount(paths);
  await act(async () => fireEvent.click(toggle()));
  expect(mockAlert).toHaveBeenCalledTimes(warnings);

  if (warnings) expect(mockAlert).toHaveBeenCalledWith(expect.objectContaining({ message: t.dash.warning }));

  expect(paths[1].getAttribute('stroke-dasharray')).toBe('20 10');
});

test('passes millimetres and the inch preference to the shared unit editor', () => {
  useStorageStore.getState().set('default-units', 'inches');
  try {
    mount([make('line', { 'stroke-dasharray': '254 127' })]);
    expect(screen.getByLabelText(t.dash.length)).toHaveValue('25.4');
    expect(screen.getAllByText('unit: in')).toHaveLength(3);
  } finally {
    useStorageStore.getState().set('default-units', 'mm');
  }
});

test('turning off dashes removes both inline and presentation declarations in one reversible command', async () => {
  const elem = make('rect', {
    'stroke-dasharray': '20 10',
    style: 'stroke-dasharray:20px 10px;stroke-dashoffset:5px;stroke-width:4px',
  });

  mount([elem]);
  await act(async () => fireEvent.click(toggle()));
  expect(elem).not.toHaveAttribute('stroke-dasharray');
  expect(elem.style.strokeDasharray).toBe('');
  expect(elem.style.strokeDashoffset).toBe('');
  expect(elem.style.strokeWidth).toBe('4px');

  const command = mockHistory.mock.calls[0][0];

  window.svgedit.transformlist = { getTransformList: () => null, removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
  await act(async () => command.unapply());
  expect(elem).toHaveAttribute('stroke-dasharray', '20 10');
  expect(elem.style.strokeDasharray).toBe('20px 10px');
  expect(elem.style.strokeDashoffset).toBe('5px');
});

test('a new physical dash pattern is independent of the imported pathLength calibration', async () => {
  const elem = make('rect', { height: '400', pathLength: '100', width: '600' });

  mount([elem]);
  await act(async () => fireEvent.click(toggle()));
  expect(elem).toHaveAttribute('stroke-dasharray', '20 10');
  expect(elem).not.toHaveAttribute('pathLength');

  const command = mockHistory.mock.calls[0][0];

  window.svgedit.transformlist = { getTransformList: () => null, removeElementFromListMap: jest.fn() };
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 };
  await act(async () => command.unapply());
  expect(elem).toHaveAttribute('pathLength', '100');
  await act(async () => command.apply());
  expect(elem).not.toHaveAttribute('pathLength');
});

test('edits only the requested interval and preserves calibrated gap and inline phase', async () => {
  const elem = make('rect', { pathLength: '200', 'stroke-dasharray': '2 1', style: 'stroke-dashoffset:4px' });

  Object.defineProperty(elem, 'getTotalLength', { value: () => 2000 });
  mount([elem]);
  expect(screen.getByLabelText(t.dash.length)).toHaveValue('2');
  await act(async () => fireEvent.change(screen.getByLabelText(t.dash.length), { target: { value: '3' } }));
  expect(elem).toHaveAttribute('stroke-dasharray', '30 10');
  expect(elem).toHaveAttribute('stroke-dashoffset', '40');
  expect(elem).not.toHaveAttribute('pathLength');
  expect(elem.style.strokeDashoffset).toBe('');
});

test('setting the final nonzero interval to zero clears the superseded pattern', async () => {
  const elem = make('rect', { 'stroke-dasharray': '20 10', style: 'stroke-dasharray:0 10; stroke-linecap:round' });

  mount([elem]);
  await act(async () => fireEvent.change(screen.getByLabelText(t.dash.gap), { target: { value: '0' } }));
  expect(elem).not.toHaveAttribute('stroke-dasharray');
  expect(elem.style.strokeDasharray).toBe('');
  expect(elem.style.strokeLinecap).toBe('round');
});

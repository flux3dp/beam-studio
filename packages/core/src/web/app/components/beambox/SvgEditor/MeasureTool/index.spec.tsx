import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { clickSelect } from '@core/app/actions/canvas/clickSelect';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { setStorage } from '@core/app/stores/storageStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import shortcuts from '@core/helpers/shortcuts';

import MeasureTool from './index';

const mockStarted = jest.fn(() => false);

jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGCanvas: () => ({ getStarted: mockStarted }) }));
jest.unmock('@core/app/stores/layer/layerStore');
jest.mock('@core/app/components/tutorials/tutorialController', () => ({ getNextStepRequirement: () => '' }));
jest.mock('@core/app/actions/canvas/preview-region-indicator', () => ({ hide: jest.fn() }));
jest.mock('@core/app/svgedit/operations/pathActions', () => ({ clear: jest.fn(), finishPath: jest.fn() }));
jest.mock('@core/app/svgedit/text/textactions', () => ({ clear: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: () => true }));

// jsdom lacks pointer capture and SVG matrices.
class View {
  constructor(
    public zoom = 1,
    public left = 0,
    public top = 0,
  ) {}

  static fromMatrix(view: View) {
    return view;
  }
  get a() {
    return this.zoom;
  }
  inverse() {
    return new View(1 / this.zoom, -this.left / this.zoom, -this.top / this.zoom);
  }
  translate(left: number, top: number) {
    return new View(this.zoom, this.left + left, this.top + top);
  }
  multiply(other: View) {
    return new View(this.zoom * other.zoom, this.left + this.zoom * other.left, this.top + this.zoom * other.top);
  }
  transformPoint({ x, y }: { x: number; y: number }) {
    return { x: this.zoom * x + this.left, y: this.zoom * y + this.top };
  }
}

const originalMatrix = window.DOMMatrix;
const ruler = () => screen.getByRole('button', { name: 'Measure' });
const key = (value: string) => {
  fireEvent.keyDown(window, { key: value });
  fireEvent.keyUp(window, { key: value });
};
const pointer = (type: string, x = 0, y = 0) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });

  fireEvent(document.getElementById('svgcanvas')!, Object.assign(event, { isPrimary: true, pointerId: 5 }));
};

beforeAll(() => {
  Object.assign(window, { DOMMatrix: View });
});
afterAll(() => {
  Object.assign(window, { DOMMatrix: originalMatrix });
});

let view: View;
let off: () => void;

beforeEach(() => {
  document.body.innerHTML = `<div id="svg_editor">
    <div id="workarea-container">
      <div id="workarea"><div id="svgcanvas"><svg id="svgcontent"><g><text>Keep</text></g></svg></div></div>
    </div>
  </div>`;
  view = new View(1, 20, 30);
  Object.assign(document.getElementById('svgcontent')!, { getScreenCTM: () => view });
  Object.assign(document.getElementById('svgcanvas')!, {
    hasPointerCapture: () => true,
    releasePointerCapture: jest.fn(),
    setPointerCapture: jest.fn(),
  });
  useCanvasStore.setState({ mouseMode: 'select', spaceKey: false });
  setStorage('default-units', 'mm');
  off = shortcuts.on(['Escape'], () => clickSelect());
});
afterEach(() => {
  off();
});

test('prevents deleting or nudging the retained selection only during measurement', () => {
  const edit = jest.fn();
  const remove = shortcuts.on(['Backspace', 'ArrowRight'], edit);

  try {
    render(<MeasureTool />);
    fireEvent.click(ruler());
    key('ArrowRight');
    key('Backspace');
    expect(edit).not.toHaveBeenCalled();
    key('Escape');
    key('ArrowRight');
    expect(edit).toHaveBeenCalledTimes(1);
  } finally {
    remove();
  }
});

test('a captured drag is isolated from editing, release clears the reading, Esc leaves the document untouched', () => {
  const area = document.getElementById('svgcanvas')!;
  const content = document.getElementById('svgcontent')!;
  const before = content.outerHTML;
  const edit = jest.fn();

  area.addEventListener('mousedown', edit);
  area.addEventListener('dblclick', edit);
  render(<MeasureTool />);
  fireEvent.click(ruler());
  pointer('pointerdown', 70, 80);
  fireEvent.mouseDown(area);
  pointer('pointermove', 470, 380);
  expect(area.setPointerCapture).toHaveBeenCalledWith(5);
  expect(screen.getByText('Distance 50.00 mm')).toBeInTheDocument();
  expect(screen.getByText('ΔX +40.00 mm')).toBeInTheDocument();
  expect(screen.getByText('ΔY +30.00 mm')).toBeInTheDocument();
  expect(screen.getByText('∠ 36.87°')).toBeInTheDocument();
  expect(content.outerHTML).toBe(before);
  pointer('pointerup');
  fireEvent.doubleClick(area);
  expect(edit).not.toHaveBeenCalled();
  expect(screen.queryByText(/Distance/)).not.toBeInTheDocument();
  expect(ruler()).toHaveAttribute('aria-pressed', 'true');

  pointer('pointerdown', 90, 90);
  key('Escape');
  expect(document.getElementById('measure-overlay')).toBeNull();
  expect(content.outerHTML).toBe(before);
  fireEvent.mouseDown(area);
  expect(edit).toHaveBeenCalledTimes(1);
});

test('replacing the SVG during a drag returns control to Select and a new measurement uses the new document', async () => {
  const canvas = document.getElementById('svgcanvas')!;
  const previous = document.getElementById('svgcontent')!;
  const next = Object.assign(previous.cloneNode(true), { getScreenCTM: () => new View(2) });
  const edit = jest.fn();

  canvas.addEventListener('mousedown', edit);
  render(<MeasureTool />);
  key('r');
  pointer('pointerdown', 20, 30);
  pointer('pointermove', 120, 30);
  expect(screen.getByText('Distance 10.00 mm')).toBeInTheDocument();

  await act(async () => {
    previous.replaceWith(next);
  });
  expect(canvas.releasePointerCapture).toHaveBeenCalledWith(5);
  expect(useCanvasStore.getState().mouseMode).toBe('select');
  expect(document.getElementById('measure-overlay')).toBeNull();
  fireEvent.mouseDown(canvas);
  expect(edit).toHaveBeenCalledTimes(1);

  key('r');
  pointer('pointerdown', 20, 30);
  pointer('pointermove', 120, 30);
  expect(screen.getByText('Distance 5.00 mm')).toBeInTheDocument();
});

test('recomputes a stationary drag after scroll, zoom and a change of units', () => {
  render(<MeasureTool />);
  key('r');
  pointer('pointerdown', 20, 30);
  pointer('pointermove', 274, 30);
  expect(screen.getByText('Distance 25.40 mm')).toBeInTheDocument();

  view = new View(1, -234, 30);
  fireEvent.scroll(document.getElementById('workarea')!);
  expect(screen.getByText('Distance 50.80 mm')).toBeInTheDocument();
  expect(document.querySelector('#measure-overlay line')).toHaveAttribute('x1', '-234');
  view = new View(2, -234, 30);
  act(() => {
    eventEmitterFactory.createEventEmitter('canvas').emit('zoom-changed', 2, 1);
    setStorage('default-units', 'inches');
  });
  expect(screen.getByText('Distance 1.000 in')).toBeInTheDocument();
  key('r');
  expect(document.getElementById('measure-overlay')).toBeNull();
});

test('pan passes through, cancelled pointers and blur clear a drag, changing tools relinquishes the canvas', () => {
  const area = document.getElementById('svgcanvas')!;
  const pan = jest.fn();

  area.addEventListener('mousedown', pan);
  render(<MeasureTool />);
  key('r');
  act(() => useCanvasStore.getState().setSpaceKey(true));
  pointer('pointerdown');
  fireEvent.mouseDown(area);
  expect(pan).toHaveBeenCalledTimes(1);
  expect(area.setPointerCapture).not.toHaveBeenCalled();
  act(() => useCanvasStore.getState().setSpaceKey(false));
  pointer('pointerdown');
  pointer('pointercancel');
  expect(screen.queryByText(/Distance/)).not.toBeInTheDocument();
  pointer('pointerdown');
  fireEvent.blur(window);
  expect(screen.queryByText(/Distance/)).not.toBeInTheDocument();
  pointer('pointerdown');
  act(() => setMouseMode('line'));
  expect(document.getElementById('measure-overlay')).toBeNull();
  expect(useCanvasStore.getState().mouseMode).toBe('line');
});

test('R stays out of text fields and ongoing edits', () => {
  render(<MeasureTool />);

  const field = document.body.appendChild(document.createElement('input'));

  field.focus();
  key('r');
  expect(ruler()).toHaveAttribute('aria-pressed', 'false');
  field.remove();
  mockStarted.mockReturnValueOnce(true);
  key('r');
  expect(ruler()).toHaveAttribute('aria-pressed', 'false');

  for (const mouseMode of ['path', 'pathedit', 'textedit', 'resize', 'warp'] as const) {
    act(() => useCanvasStore.setState({ mouseMode }));
    key('r');
    expect(useCanvasStore.getState().mouseMode).toBe(mouseMode);
    expect(ruler()).toBeDisabled();
  }
});

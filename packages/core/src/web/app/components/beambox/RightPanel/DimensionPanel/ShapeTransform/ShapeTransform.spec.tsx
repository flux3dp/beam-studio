import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { cancelWarp, setWarpPanelHost, useWarpDraft } from '@core/app/svgedit/warp/draft';
import CanvasWarpEditor from './CanvasWarpEditor';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useScreenStore } from '@core/app/stores/screenStore';
import english from '@core/app/lang/en';
import { commit } from '@core/app/svgedit/warp/commit';
import { bake, prepareScene, renderImages } from '@core/app/svgedit/warp/scene';

import ShapeTransform from '.';

jest.mock('@core/helpers/addOn/innerEngraving', () => ({ useInnerEngravingActive: () => false }));
jest.mock('@core/helpers/useI18n', () => () => english);
jest.mock('@core/app/svgedit/history/undoManager', () => ({ getRevision: () => 0 }));
jest.mock('@core/app/svgedit/warp/commit', () => ({ commit: jest.fn() }));
jest.mock('@core/app/svgedit/warp/scene', () => ({
  bake: jest.fn(),
  prepareScene: jest.fn(),
  renderImages: jest.fn(),
}));

const elem = document.createElementNS('http://www.w3.org/2000/svg', 'path');
const renderEditor = () =>
  render(
    <>
      <svg id="svgroot">
        <svg id="svgcontent" />
      </svg>
      <div id="warp-properties" ref={setWarpPanelHost} />
      <ShapeTransform elem={elem} />
      <CanvasWarpEditor />
    </>,
  );
const t = english.beambox.right_panel.object_panel.shape_transform!;

beforeEach(() => {
  jest.clearAllMocks();
  elem.id = 'sample';
  Object.defineProperty(window, 'CSS', { configurable: true, value: { ...window.CSS, escape: (s: string) => s } });
  jest.mocked(prepareScene).mockResolvedValue({
    box: { height: 60, width: 100, x: 0, y: 0 },
    leaves: [
      {
        element: elem,
        segments: [
          { acceleration: 0, end: { x: 0, y: 0 }, kind: 'move', speed: 0 },
          { acceleration: 0, at: (t) => ({ x: t, y: t }), end: { x: 1, y: 1 }, kind: 'draw', speed: 2 },
        ],
      },
    ],
    roots: [elem],
    selected: elem,
    templates: [elem],
  });
  jest.mocked(renderImages).mockResolvedValue(new Map());
});

test.each([
  [t.warp, 4],
  [t.deform, 16],
] as const)('%s keyboard handles preview, Enter applies once', async (label, count) => {
  renderEditor();
  fireEvent.click(screen.getByRole('button', { name: t.title }));

  fireEvent.click(await screen.findByRole('button', { name: label }));

  const radio = await screen.findByRole('radio', { name: label });

  await waitFor(() => expect(radio).toBeEnabled());
  fireEvent.click(radio);

  const handles = await screen.findAllByRole('button', { name: /Control point/ });

  expect(handles).toHaveLength(count);

  const apply = screen.getByRole('button', { name: 'Apply' });

  expect(apply).toBeDisabled();

  const path = handles[0].closest('svg')!.querySelector('path')!;
  const original = path.getAttribute('d');

  fireEvent.keyDown(handles[0], { key: 'ArrowRight' });
  expect(path.getAttribute('d')).not.toBe(original);
  expect(apply).toBeEnabled();
  fireEvent.keyDown(handles[0], { key: 'Enter' });
  await waitFor(() => expect(commit).toHaveBeenCalledTimes(1));
  expect(bake).toHaveBeenCalledTimes(1);
});

test.each(['path', 'pathedit', 'textedit', 'pre_preview', 'preview', 'preview_color'] as const)(
  'keeps the %s operation in control of its canvas',
  (mouseMode) => {
    useCanvasStore.setState({ mouseMode });
    try {
      renderEditor();
      expect(screen.getByRole('button', { name: t.title })).toBeDisabled();
      expect(useCanvasStore.getState().mouseMode).toBe(mouseMode);
    } finally {
      act(() => useCanvasStore.setState({ mouseMode: 'select' }));
    }
  },
);

test('Escape discards the draft', async () => {
  renderEditor();
  fireEvent.click(screen.getByRole('button', { name: t.title }));

  fireEvent.click(await screen.findByRole('button', { name: t.warp }));

  const radio = await screen.findByRole('radio', { name: t.warp });

  await waitFor(() => expect(radio).toBeEnabled());
  fireEvent.click(radio);

  const point = (await screen.findAllByRole('button', { name: /Control point/ }))[0];

  fireEvent.keyDown(point, { key: 'ArrowDown', shiftKey: true });
  fireEvent.keyDown(point, { key: 'Escape' });
  expect(document.getElementById('warp-overlay')).toBeNull();
  expect(commit).not.toHaveBeenCalled();
});

test.each(['Enter after clicking a zoom button', 'pressing the layer panel'])('%s applies the draft', async (how) => {
  renderEditor();

  const panel = document.body.appendChild(document.createElement('div'));
  const button = panel.appendChild(document.createElement('button'));

  try {
    fireEvent.click(screen.getByRole('button', { name: t.title }));
    fireEvent.click(await screen.findByRole('button', { name: t.warp }));
    fireEvent.keyDown((await screen.findAllByRole('button', { name: /Control point/ }))[0], { key: 'ArrowDown' });
    expect(commit).not.toHaveBeenCalled();

    if (how.startsWith('Enter')) {
      // reached with Tab, the button keeps its own Enter
      expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(true);
      expect(commit).not.toHaveBeenCalled();
      fireEvent.pointerDown(button);
      fireEvent.keyDown(button, { key: 'Enter' });
    } else {
      panel.id = 'layerpanel';
      fireEvent.pointerDown(button);
    }

    expect(commit).toHaveBeenCalledTimes(1);
    expect(document.getElementById('warp-overlay')).toBeNull();
  } finally {
    panel.remove();
    act(() => void cancelWarp());
  }
});

test('typing in another field neither applies nor discards the draft', async () => {
  renderEditor();

  const field = document.body.appendChild(document.createElement('input'));

  try {
    fireEvent.click(screen.getByRole('button', { name: t.title }));
    fireEvent.click(await screen.findByRole('button', { name: t.warp }));

    const point = (await screen.findAllByRole('button', { name: /Control point/ }))[0];

    fireEvent.keyDown(point, { key: 'ArrowDown' });

    for (const key of ['a', 'Backspace', 'Enter']) {
      // fireEvent returns false when the key was prevented
      expect(fireEvent.keyDown(field, { key })).toBe(true);
    }
    expect(commit).not.toHaveBeenCalled();
    expect(document.getElementById('warp-overlay')).not.toBeNull();
  } finally {
    field.remove();
    act(() => void cancelWarp());
  }
});

test('bitmap drag hides the source until release, newer edits cancel the old request and Apply reuses the result', async () => {
  const box = { height: 60, width: 100, x: 0, y: 0 };
  const leaf = {
    element: elem,
    image: {
      aspect: 'none',
      corners: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 0, y: 60 },
      ],
      display: 'display',
      filter: 'url(#filter#333333)',
      fullColor: false,
      height: 60,
      shading: true,
      source: 'original',
      threshold: 128,
      width: 100,
    },
  };

  jest
    .mocked(prepareScene)
    .mockResolvedValue({ box, leaves: [leaf], roots: [elem], selected: elem, templates: [elem] });

  const results = new Map([[leaf, { box, display: 'warped', pixels: 6000, source: 'warped-original' }]]);
  const calls: Array<(images: typeof results) => void> = [];

  jest.mocked(renderImages).mockImplementation(() => new Promise((resolve) => calls.push(resolve)));
  renderEditor();
  fireEvent.click(screen.getByRole('button', { name: t.title }));

  fireEvent.click(await screen.findByRole('button', { name: t.warp }));

  const radio = await screen.findByRole('radio', { name: t.warp });

  await waitFor(() => expect(radio).toBeEnabled());
  fireEvent.click(radio);

  const handle = (await screen.findAllByRole('button', { name: /Control point/ }))[0];
  const svg = handle.closest('svg')!;
  const pointer = (type: string, x: number) => {
    const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 0 });

    Object.assign(event, { isPrimary: true, pointerId: 1 });
    fireEvent(handle, event);
  };

  Object.assign(handle, { focus: jest.fn(), setPointerCapture: jest.fn() });
  Object.assign(svg, { getScreenCTM: () => ({ inverse: () => ({}) }) });

  const originalPoint = window.DOMPoint;

  Object.defineProperty(window, 'DOMPoint', {
    configurable: true,
    value: class {
      constructor(
        public x: number,
        public y: number,
      ) {}
      matrixTransform() {
        return this;
      }
    },
  });
  try {
    expect(svg.querySelector('image')?.getAttribute('href')).toBe('display');
    pointer('pointerdown', 0);
    pointer('pointermove', 2);
    expect(svg.querySelector('image')).toBeNull();
    expect(renderImages).not.toHaveBeenCalled();
    pointer('pointerup', 2);
    await waitFor(() => expect(renderImages).toHaveBeenCalledTimes(1));

    const stale = jest.mocked(renderImages).mock.calls[0][2];

    pointer('pointerdown', 2);
    expect(stale.aborted).toBe(true);
    pointer('pointerup', 5);
    await waitFor(() => expect(renderImages).toHaveBeenCalledTimes(2));
    await act(async () => calls[0](results));
    expect(svg.querySelector('image')).toBeNull();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
    await act(async () => calls[1](results));
    expect(svg.querySelector('image')?.getAttribute('href')).toBe('warped');
    expect(svg.querySelector('image')).toHaveAttribute('filter', 'url(#filter#333333)');
    pointer('pointerdown', 5);
    pointer('pointerup', 110);
    expect(screen.getByRole('alert')).toHaveTextContent(t.invalid);
    expect(svg.querySelector('image')).toHaveAttribute('href', 'warped');
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
    expect(renderImages).toHaveBeenCalledTimes(2);
    pointer('pointerdown', 110);
    pointer('pointerup', 4);
    await waitFor(() => expect(renderImages).toHaveBeenCalledTimes(3));
    await act(async () => calls[2](results));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(renderImages).toHaveBeenCalledTimes(3);
    expect(commit).toHaveBeenCalledTimes(1);
  } finally {
    Object.defineProperty(window, 'DOMPoint', { configurable: true, value: originalPoint });
  }
});

test('mobile object-panel item opens from the keyboard with its accessible name', async () => {
  useScreenStore.setState({ isMobile: true });
  try {
    renderEditor();

    const trigger = screen.getByRole('button', { name: t.title });

    expect(trigger).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(trigger, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('button', { name: t.warp }));
    await waitFor(() => expect(screen.getByRole('radio', { name: t.warp })).toBeEnabled());
  } finally {
    act(() => useScreenStore.setState({ isMobile: false }));
  }
});

test.each([
  [t.warp, 9],
  [t.deform, 3],
] as const)(
  '%s keeps the previous artwork visible when a fold is repaired with the same handle',
  async (label, steps) => {
    renderEditor();
    fireEvent.click(screen.getByRole('button', { name: t.title }));

    fireEvent.click(await screen.findByRole('button', { name: label }));

    const radio = await screen.findByRole('radio', { name: label });

    await waitFor(() => expect(radio).toBeEnabled());
    fireEvent.click(radio);

    const point = (await screen.findAllByRole('button', { name: /Control point/ }))[0];
    const artwork = point.closest('svg')!.querySelector('path')!;
    const apply = screen.getByRole('button', { name: 'Apply' });

    for (let i = 0; i < steps; i++) fireEvent.keyDown(point, { key: 'ArrowRight', shiftKey: true });

    const valid = artwork.getAttribute('d');

    expect(apply).toBeEnabled();
    fireEvent.keyDown(point, { key: 'ArrowRight', shiftKey: true });
    expect(screen.getByRole('alert')).toHaveTextContent(t.invalid);
    expect(artwork).toHaveAttribute('d', valid);
    expect(apply).toBeDisabled();
    fireEvent.keyDown(point, { key: 'Enter' });
    expect(commit).not.toHaveBeenCalled();
    fireEvent.keyDown(point, { key: 'ArrowLeft', shiftKey: true });
    expect(apply).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
  },
);

afterEach(() => {
  act(() => {
    cancelWarp();
  });
});

test('drawing the live overlay leaves the serializable selection and its checkpoint copy untouched', async () => {
  renderEditor();

  const content = document.querySelector('#svgcontent')!;

  content.append(elem);
  elem.setAttribute('d', 'M0 0L50 60');

  const markup = new XMLSerializer().serializeToString(content);

  fireEvent.click(screen.getByRole('button', { name: t.title }));
  fireEvent.click(await screen.findByRole('button', { name: t.warp }));

  const handle = (await screen.findAllByRole('button', { name: /Control point/ }))[0];

  fireEvent.keyDown(handle, { key: 'ArrowDown' });
  expect(document.querySelector('#warp-overlay')?.parentElement).toBe(content.parentElement);
  expect(new XMLSerializer().serializeToString(content.cloneNode(true))).toBe(markup);
  expect(useWarpDraft.getState().draft?.element).toBe(elem);
  fireEvent.keyDown(handle, { key: 'Escape' });
  expect(new XMLSerializer().serializeToString(content)).toBe(markup);
  expect(document.querySelector('#warp-original-visibility')).toBeNull();
});

test('mode comparison retains independent point positions and reset only affects the visible mesh', async () => {
  renderEditor();
  fireEvent.click(screen.getByRole('button', { name: t.title }));
  fireEvent.click(await screen.findByRole('button', { name: t.warp }));

  const first = () => screen.getAllByRole('button', { name: /Control point/ })[0];
  const point = () => first().querySelector('circle')!;
  const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));

  await screen.findAllByRole('button', { name: /Control point/ });
  fireEvent.keyDown(first(), { key: 'ArrowRight', shiftKey: true });
  choose(t.deform);
  fireEvent.keyDown(first(), { key: 'ArrowDown' });
  choose(t.warp);
  expect(point()).toHaveAttribute('cx', '10');
  choose(t.deform);
  expect(point()).toHaveAttribute('cy', '1');
  fireEvent.click(screen.getByRole('button', { name: t.reset_preview }));
  expect(point()).toHaveAttribute('cy', '0');
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();
  choose(t.warp);
  expect(point()).toHaveAttribute('cx', '10');
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(commit).toHaveBeenCalledTimes(1);
});

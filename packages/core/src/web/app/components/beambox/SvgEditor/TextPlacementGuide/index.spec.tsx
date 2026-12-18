import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import i18n from '@core/helpers/i18n';

import TextPlacementGuide from './index';

jest.mock('@core/app/svgedit/text/textedit/curText', () => ({ getCurText: () => ({ font_size: 200 }) }));

const t = i18n.lang.beambox.right_panel.object_panel.option_panel;
const matrix = {
  a: 0.2,
  b: 0,
  c: 0,
  d: 0.2,
  e: 0,
  f: 0,
};

const rect = (x: number, y: number, width: number, height: number): DOMRect => ({
  get bottom() {
    return this.y + this.height;
  },
  height,
  get left() {
    return this.x;
  },
  get right() {
    return this.x + this.width;
  },
  toJSON: jest.fn(),
  get top() {
    return this.y;
  },
  width,
  x,
  y,
});

const setup = (artwork = '<use data-svg="true" />') => {
  const { container, unmount } = render(
    <>
      <div id="workarea" role="main" />
      <TextPlacementGuide />
    </>,
  );
  const area = screen.getByRole('main');

  area.innerHTML = `<svg>
    <rect id="canvasBackgroundRect" />
    <svg id="svgcontent"><g class="layer">
      ${artwork}
      <text x="1100" y="650" font-size="100"><tspan>JOY</tspan></text>
    </g></svg>
  </svg>`;

  const content = area.querySelector('#svgcontent')!;
  const element = content.querySelector('g > :first-child')!;
  const text = content.querySelector('text')!;
  const textBounds = rect(220, 110, 40, 24);

  area.getBoundingClientRect = () => rect(40, 60, 900, 600);
  area.querySelector('#canvasBackgroundRect')!.getBoundingClientRect = () => rect(100, 80, 600, 400);
  Object.assign(content, { getScreenCTM: () => matrix });
  Object.assign(element, {
    getBoundingClientRect: () => rect(211, 100, 84, 42),
    getScreenCTM: () => matrix,
  });
  Object.assign(text, {
    getBBox: () => ({ width: textBounds.width * 5 }),
    getBoundingClientRect: () => textBounds,
    getScreenCTM: () => matrix,
  });

  const select = () => act(() => useSelectedElementStore.getState().setSelectedElement(text));
  const guide = () => container.querySelector('[data-text-placement-guide]');

  return { area, content, element, guide, select, text, textBounds, unmount };
};

beforeEach(() => {
  jest.clearAllMocks();
  useCameraPreviewStore.setState({ isPreviewMode: false, isStarting: false });
  useCanvasStore.setState({ mouseMode: 'select' });
  useSelectedElementStore.getState().setSelectedElement(null);
});

it('previews the insertion point at the current font size, leaving the document untouched', async () => {
  const { area, content, guide } = setup();
  const before = content.outerHTML;

  act(() => useCanvasStore.setState({ mouseMode: 'text' }));
  fireEvent(area, new MouseEvent('pointermove', { clientX: 220, clientY: 130 }));
  expect(await screen.findByRole('status')).toHaveTextContent(t.text_guide_artwork);
  expect(guide()?.querySelector('line[x1="220"][x2="220"]')).toHaveAttribute('y2', '90');
  expect(guide()?.querySelector('line[y1="130"][y2="130"]')).toBeInTheDocument();
  expect(content.outerHTML).toBe(before);
  fireEvent(area, new MouseEvent('pointerleave'));
  await waitFor(() => expect(guide()).toBeNull());
});

it.each(['<use data-svg="true" />', '<rect />'])(
  'tracks rename, undo and movement across %s bounds',
  async (artwork) => {
    const { guide, select, text, textBounds } = setup(artwork);

    select();

    const status = screen.getByRole('status');

    expect(status).toHaveTextContent(t.text_guide_artwork);
    expect(guide()?.querySelector('rect[width="40"]')).toBeInTheDocument();
    textBounds.width = 180;
    text.firstElementChild!.textContent = 'A much longer name';
    await waitFor(() => expect(status).toHaveTextContent(t.text_guide_overflow));
    expect(guide()).toHaveAttribute('data-overflow');
    textBounds.width = 40;
    text.firstElementChild!.textContent = 'JOY';
    await waitFor(() => expect(status).toHaveTextContent(t.text_guide_artwork));
    textBounds.x = 190;
    text.setAttribute('x', '950');
    await waitFor(() => expect(status).toHaveTextContent(t.text_guide_overflow));
    textBounds.x = 220;
    text.setAttribute('x', '1100');
    await waitFor(() => expect(status).toHaveTextContent(t.text_guide_artwork));
    act(() => useSelectedElementStore.getState().setSelectedElement(null));
    expect(guide()).toBeNull();
  },
);

it.each(['<path />', '<rect visibility="hidden" />', '<rect transform="rotate(20)" />'])(
  'uses the work area when no suitable reference exists (%s)',
  async (artwork) => {
    const { element, guide, select, text, textBounds, unmount } = setup(artwork);

    if (element.hasAttribute('transform')) Object.assign(element, { getScreenCTM: () => ({ ...matrix, b: 1 }) });

    if (element.hasAttribute('visibility')) element.setAttribute('style', 'visibility: hidden');

    select();
    expect(screen.queryByRole('status')).toBeNull();
    expect(guide()).toBeInTheDocument();
    textBounds.width = 500;
    text.setAttribute('font-size', '200');
    expect(await screen.findByRole('status')).toHaveTextContent(t.text_guide_workarea);
    unmount();
    expect(guide()).toBeNull();
  },
);

it.each(['data-fit-text', 'data-textpath', 'data-params-label', 'data-verti'])('leaves %s editing alone', (attr) => {
  const { guide, select, text } = setup();

  text.setAttribute(attr, 'true');
  select();
  expect(guide()).toBeNull();
});

it('keeps an empty insertion visible, ignores IME events and clears when the document is replaced', async () => {
  const { content, guide, select, text } = setup();

  text.firstElementChild!.textContent = '';
  act(() => useCanvasStore.setState({ mouseMode: 'textedit' }));
  select();
  expect(guide()?.querySelector('line[x1="220"][x2="220"]')).toHaveAttribute('y2', '110');
  expect(fireEvent.compositionStart(text)).toBe(true);
  text.firstElementChild!.textContent = '名字';
  expect(fireEvent.compositionEnd(text)).toBe(true);
  await waitFor(() => expect(guide()?.querySelector('rect[width="40"]')).toBeInTheDocument());
  content.remove();
  await waitFor(() => expect(guide()).toBeNull());
});

it('updates the warning as handles resize the text, and pauses while previewing', async () => {
  const { guide, select, text, textBounds } = setup();

  select();
  act(() => useCanvasStore.setState({ mouseMode: 'resize' }));
  textBounds.width = 110;
  text.setAttribute('transform', 'scale(2.75 1)');
  await waitFor(() => expect(guide()).toHaveAttribute('data-overflow'));
  textBounds.width = 40;
  text.removeAttribute('transform');
  await waitFor(() => expect(guide()).not.toHaveAttribute('data-overflow'));
  act(() => useCameraPreviewStore.setState({ isPreviewMode: true }));
  expect(guide()).toBeNull();
});

it('does not guess between overlapping references', () => {
  const { element, guide, select } = setup('<rect /><use data-svg="true" />');

  Object.assign(element.nextElementSibling!, {
    getBoundingClientRect: element.getBoundingClientRect,
    getScreenCTM: () => matrix,
  });
  select();
  expect(guide()).toBeInTheDocument();
  expect(screen.queryByRole('status')).toBeNull();
});

it('skips per-object geometry in large arrays', () => {
  const { element, guide, select } = setup('<rect />'.repeat(1000));
  const measure = jest.spyOn(element, 'getBoundingClientRect');

  select();
  expect(guide()).toBeInTheDocument();
  expect(measure).not.toHaveBeenCalled();
  measure.mockRestore();
});

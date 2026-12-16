import React from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';

import OutlineNotice from './OutlineNotice';

const mockSelect = jest.fn();
const mockZoom = jest.fn();
const mockToggle = jest.fn();
let mockMode = CanvasMode.PathPreview;
let mockSelection: SVGElement[] = [];
let mockCanvas = 'first';

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: {
    getState: () => ({
      mode: mockMode,
      togglePathPreview: () => {
        mockToggle();
        mockMode = CanvasMode.Draw;
      },
    }),
  },
}));
jest.mock('@core/app/stores/canvases/canvasesStore', () => ({
  useCanvasesStore: Object.assign(() => mockCanvas, { getState: () => ({ activeCanvasId: mockCanvas }) }),
}));
jest.mock('@core/app/stores/documentStore', () => ({ useDocumentStore: () => false }));
jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: () => mockSelection,
  selectOnly: (...args: unknown[]) => mockSelect(...args),
}));
jest.mock('@core/app/svgedit/canvases/scope', () => ({ getCanvasLayerSelector: () => '' }));
jest.mock('@core/app/svgedit/zoomToSelection', () => () => mockZoom());
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ useInnerEngravingActive: () => false }));

async function open() {
  render(<OutlineNotice />);
  fireEvent.click(await screen.findByText(/Matching outlines/));

  return screen.findByRole('button', { name: /Show object #b/ });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCanvas = 'first';
  mockMode = CanvasMode.PathPreview;
  mockSelection = [];
  document.body.innerHTML =
    '<svg id="svgcontent"><g class="layer" fill="none" stroke="black"><rect width="30" height="20" id="a"/><rect width="30" height="20" id="b"/></g></svg>';
});

it('returns to Design and locates one specific original only on request', async () => {
  const locate = await open();

  expect(mockSelect).not.toHaveBeenCalled();
  fireEvent.click(locate);
  await waitFor(() => expect(mockZoom).toHaveBeenCalledTimes(1));
  expect(mockSelect).toHaveBeenCalledWith([document.getElementById('b')], true);
  expect(mockToggle).toHaveBeenCalledTimes(1);
});

it.each(['canvas', 'selection', 'geometry', 'identity'])(
  'does not follow a stale result after changing %s',
  async (change) => {
    const locate = await open();
    const item = document.getElementById('b')!;

    if (change === 'canvas') mockCanvas = 'second';

    if (change === 'selection') mockSelection = [document.querySelector('rect')!];

    if (change === 'geometry') item.setAttribute('x', '1');

    if (change === 'identity') item.replaceWith(item.cloneNode(true));

    fireEvent.click(locate);
    expect(mockToggle).not.toHaveBeenCalled();
    expect(mockSelect).not.toHaveBeenCalled();
    expect(screen.queryByText(/Matching outlines/)).toBeNull();
  },
);

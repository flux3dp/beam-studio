import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';

import SelectionActions from './SelectionActions';

const mockPanels = { panelLayerControls: 'visible', panelObjectProperties: 'hidden' };
const mockShowPanel = jest.fn();
const mockDispose = jest.fn();
let mockLayoutChange: () => void;

jest.mock('@core/app/widgets/dockable/utils', () => ({
  getPanelVisibility: (id: keyof typeof mockPanels) => mockPanels[id],
  onDockLayoutChange: (update: () => void) => {
    mockLayoutChange = update;

    return { dispose: mockDispose };
  },
  showPanel: (id: string) => mockShowPanel(id),
}));

const select = (tag: null | string) => {
  const element = tag ? document.createElementNS('http://www.w3.org/2000/svg', tag) : null;

  act(() => useSelectedElementStore.getState().setSelectedElement(element));

  return element;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockPanels.panelLayerControls = 'visible';
  mockPanels.panelObjectProperties = 'hidden';
  useCameraPreviewStore.setState({ isPreviewMode: false, isStarting: false });
  useCanvasStore.setState({ mouseMode: 'select' });
  useSelectedElementStore.getState().setSelectedElement(null);
});

it.each([
  ['text', 'Edit text'],
  ['image', 'Edit image'],
  ['rect', 'Edit shape'],
  ['path', 'Edit shape'],
  ['g', 'Edit object'],
])('%s opens Objects only on request, preserving the selection', (tag, label) => {
  render(<SelectionActions />);
  expect(screen.queryByRole('button')).toBeNull();

  const element = select(tag);
  const button = screen.getByRole('button', { name: label });

  expect(button).toHaveAttribute('aria-keyshortcuts', 'O');
  expect(button).not.toHaveFocus();
  expect(mockShowPanel).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(mockShowPanel).toHaveBeenCalledWith('panelObjectProperties');
  expect(useSelectedElementStore.getState().selectedElement).toBe(element);

  mockPanels.panelObjectProperties = 'visible';
  mockPanels.panelLayerControls = 'hidden';
  act(mockLayoutChange);
  expect(screen.queryByRole('button')).toBeNull();

  mockPanels.panelObjectProperties = 'hidden';
  act(mockLayoutChange);
  expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
  select(null);
  expect(screen.queryByRole('button')).toBeNull();
  expect(mockDispose).toHaveBeenCalledTimes(1);
});

it('restores only missing panels and returns keyboard focus to the canvas', () => {
  mockPanels.panelLayerControls = 'missing';
  mockPanels.panelObjectProperties = 'missing';
  select('text');
  render(
    <>
      <div id="workarea" role="main" tabIndex={0} />
      <SelectionActions />
    </>,
  );
  expect(screen.getAllByRole('button')).toHaveLength(2);
  mockPanels.panelObjectProperties = 'visible';
  act(mockLayoutChange);

  const layers = screen.getByRole('button', { name: 'Layers' });

  expect(layers).toHaveAttribute('aria-keyshortcuts', 'L');
  expect(screen.getAllByRole('button')).toHaveLength(1);
  layers.focus();
  fireEvent.click(layers, { detail: 0 });
  expect(mockShowPanel).toHaveBeenCalledWith('panelLayerControls');
  expect(screen.getByRole('main')).toHaveFocus();
  mockPanels.panelLayerControls = 'visible';
  act(mockLayoutChange);
  expect(screen.queryByRole('button')).toBeNull();
});

it('stays out of camera previews, editing modes and active gestures', () => {
  select('image');
  render(<SelectionActions />);
  act(() => useCameraPreviewStore.setState({ isStarting: true }));
  expect(screen.queryByRole('button')).toBeNull();
  act(() => useCameraPreviewStore.setState({ isPreviewMode: true, isStarting: false }));
  expect(screen.queryByRole('button')).toBeNull();
  act(() => useCameraPreviewStore.setState({ isPreviewMode: false }));
  expect(screen.getByRole('button')).toBeInTheDocument();

  for (const mouseMode of ['pre_preview', 'preview', 'pathedit', 'textedit', 'resize', 'warp'] as const) {
    act(() => useCanvasStore.setState({ mouseMode }));
    expect(screen.queryByRole('button')).toBeNull();
  }
});

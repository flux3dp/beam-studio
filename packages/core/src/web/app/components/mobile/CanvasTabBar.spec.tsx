import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { CanvasContext } from '@core/app/contexts/CanvasContext';

jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({ importImage: jest.fn() }));
jest.mock('@core/app/actions/dialog-caller', () => ({ showDocumentSettings: jest.fn() }));
jest.mock('@core/app/components/beambox/RightPanel/contexts/ObjectPanelController', () => ({
  updateActiveKey: jest.fn(),
}));
jest.mock('@core/app/components/beambox/RightPanel/contexts/RightPanelController', () => ({
  setDisplayLayer: jest.fn(),
}));
jest.mock('@core/app/components/pass-through', () => ({ showPassThrough: jest.fn() }));
jest.mock('@core/app/stores/cameraPreview', () => ({
  useCameraPreviewStore: () => ({ isDrawing: false, isStarting: false }),
}));

const mockCanvasState = { mode: 1, mouseMode: 'select', toggleDrawerMode: jest.fn() };

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: () => mockCanvasState,
}));

const mockHistoryState = { canRedo: true, canUndo: true };

jest.mock('@core/app/svgedit/history/historyStore', () => ({
  useHistoryStore: (selector: (state: typeof mockHistoryState) => unknown) => selector(mockHistoryState),
}));
jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ setMouseMode: jest.fn() }));
jest.mock('@core/app/stores/screenStore', () => ({ useIsMobile: () => true }));

const mockUndo = jest.fn();
const mockRedo = jest.fn();

jest.mock('@core/app/svgedit/history/utils', () => ({
  redo: (...args: unknown[]) => mockRedo(...args),
  undo: (...args: unknown[]) => mockUndo(...args),
}));
jest.mock('@core/app/svgedit/text/createNewText', () => jest.fn());
jest.mock('@core/app/svgedit/workarea', () => ({ zoom: jest.fn() }));
jest.mock('@core/helpers/device/camera/previewMode', () => ({ handlePreviewClick: jest.fn() }));
jest.mock('../settings/modal/SettingsModal', () => ({ showSettingsModal: jest.fn() }));

import CanvasTabBar from './CanvasTabBar';

const renderTabBar = (hasPassthroughExtension = false) =>
  render(
    <CanvasContext value={{ hasPassthroughExtension } as any}>
      <CanvasTabBar />
    </CanvasContext>,
  );

const mockScrollMetrics = (element: HTMLElement, { client, left, width }: Record<string, number>) => {
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: client });
  Object.defineProperty(element, 'scrollWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'scrollLeft', { configurable: true, value: left, writable: true });
};

describe('CanvasTabBar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCanvasState.mode = 1;
    mockHistoryState.canUndo = true;
    mockHistoryState.canRedo = true;
  });

  test('renders the tools in order, with no empty item and without Undo/Redo among them', () => {
    const { container } = renderTabBar(true);
    const titles = Array.from(container.querySelectorAll('.adm-tab-bar-item-title')).map((el) => el.textContent);

    expect(titles).toEqual([
      'Camera',
      'Image',
      'Elements',
      'Text',
      'AI Create',
      'Generators',
      'Layer',
      'Object List',
      'Pen',
      'Document',
      'Settings',
      'Passthrough',
    ]);
    expect(container.querySelectorAll('.adm-tab-bar-item')).toHaveLength(12);
  });

  test('pins Undo and Redo outside the scrolling tools, inside the region named Tools', () => {
    const { getByRole, getByTestId } = renderTabBar();
    const group = getByRole('region', { name: 'Tools' });
    const undo = getByRole('button', { name: 'Undo' });
    const redo = getByRole('button', { name: 'Redo' });

    expect(group).toContainElement(undo);
    expect(getByTestId('tab-bar-scroller')).not.toContainElement(undo);
    expect(getByTestId('tab-bar-scroller')).not.toContainElement(redo);
  });

  test('Undo/Redo skip the shortcut scope check in Draw mode', () => {
    const { getByRole } = renderTabBar();

    fireEvent.click(getByRole('button', { name: 'Undo' }));
    fireEvent.click(getByRole('button', { name: 'Redo' }));
    expect(mockUndo).toHaveBeenCalledWith({ checkShortCutsScope: false });
    expect(mockRedo).toHaveBeenCalledWith({ checkShortCutsScope: false });
  });

  test('Undo/Redo use the default options outside Draw mode', () => {
    mockCanvasState.mode = 2;

    const { getByRole } = renderTabBar();

    fireEvent.click(getByRole('button', { name: 'Undo' }));
    fireEvent.click(getByRole('button', { name: 'Redo' }));
    expect(mockUndo).toHaveBeenCalledWith();
    expect(mockRedo).toHaveBeenCalledWith();
  });

  test('Undo/Redo are disabled when there is nothing to undo or redo', () => {
    mockHistoryState.canUndo = false;
    mockHistoryState.canRedo = false;

    const { getByRole } = renderTabBar();

    expect(getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(getByRole('button', { name: 'Redo' })).toBeDisabled();
  });

  test('shows a fade on each edge where tools are hidden', () => {
    const { container, getByTestId } = renderTabBar();
    const scroller = getByTestId('tab-bar-scroller');
    const [left, right] = Array.from(container.querySelectorAll('.fade'));

    expect(left).not.toHaveClass('visible');
    expect(right).not.toHaveClass('visible');

    mockScrollMetrics(scroller, { client: 375, left: 0, width: 673 });
    fireEvent.scroll(scroller);
    expect(left).not.toHaveClass('visible');
    expect(right).toHaveClass('visible');

    mockScrollMetrics(scroller, { client: 375, left: 100, width: 673 });
    fireEvent.scroll(scroller);
    expect(left).toHaveClass('visible');
    expect(right).toHaveClass('visible');

    mockScrollMetrics(scroller, { client: 375, left: 298, width: 673 });
    fireEvent.scroll(scroller);
    expect(left).toHaveClass('visible');
    expect(right).not.toHaveClass('visible');

    mockScrollMetrics(scroller, { client: 375, left: 0, width: 375 });
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(left).not.toHaveClass('visible');
    expect(right).not.toHaveClass('visible');
  });

  test('tools are focusable buttons that Enter activates', () => {
    const { getByText } = renderTabBar();
    const document = getByText('Document').closest('.adm-tab-bar-item') as HTMLElement;
    const { showDocumentSettings } = jest.requireMock('@core/app/actions/dialog-caller');

    expect(document).toHaveAttribute('role', 'button');
    expect(document).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(showDocumentSettings).toHaveBeenCalledTimes(1);
  });

  test('Object list, beside Layers, opens its sheet without touching the selection', () => {
    const { getByText } = renderTabBar();
    const { setDisplayLayer } = jest.requireMock(
      '@core/app/components/beambox/RightPanel/contexts/RightPanelController',
    );

    fireEvent.keyDown(getByText('Object List').closest('.adm-tab-bar-item')!, { key: 'Enter' });

    expect(mockCanvasState.toggleDrawerMode).toHaveBeenCalledWith('object-list');
    // the Layers sheet gives way
    expect(setDisplayLayer).toHaveBeenCalledWith(false);
  });

  test('hides the Passthrough tab when Passthrough is off for the document', () => {
    const { getByText, queryByText } = render(
      <CanvasContext value={{ hasPassthroughExtension: false } as any}>
        <CanvasTabBar />
      </CanvasContext>,
    );

    expect(getByText('Document')).toBeInTheDocument();
    expect(queryByText('Passthrough')).not.toBeInTheDocument();
  });

  test('shows the Passthrough tab when Passthrough is on', () => {
    const { getByText } = render(
      <CanvasContext value={{ hasPassthroughExtension: true } as any}>
        <CanvasTabBar />
      </CanvasContext>,
    );

    expect(getByText('Passthrough')).toBeInTheDocument();
  });
});

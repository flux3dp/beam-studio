import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import alertCaller from '@core/app/actions/alert-caller';
import { PreviewMode } from '@core/app/constants/cameraConstants';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { setCameraPreviewState } from '@core/app/stores/cameraPreview';
import { setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useScreenStore } from '@core/app/stores/screenStore';
import { useDocumentStore } from '@core/app/stores/documentStore';

import { LONG_PRESS_MS, PreviewFloatingBar } from './PreviewFloatingBar';

const mockSwitchPreviewMode = jest.fn();
const mockToggleFullWorkareaLiveMode = jest.fn();
const mockResetFishEyeObjectHeight = jest.fn();

jest.mock('@core/app/actions/beambox/preview-mode-controller', () => ({
  resetFishEyeObjectHeight: () => mockResetFishEyeObjectHeight(),
  switchPreviewMode: (...args: any[]) => mockSwitchPreviewMode(...args),
  toggleFullWorkareaLiveMode: () => mockToggleFullWorkareaLiveMode(),
}));

const mockResetCoordinates = jest.fn();
const mockClear = jest.fn();

jest.mock('@core/app/actions/beambox/preview-mode-background-drawer', () => ({
  clear: () => mockClear(),
  resetCoordinates: () => mockResetCoordinates(),
}));

const mockEndPreviewMode = jest.fn();
const mockHandlePreviewClick = jest.fn();

jest.mock('@core/helpers/device/camera/previewMode', () => ({
  endPreviewMode: () => mockEndPreviewMode(),
  handlePreviewClick: () => mockHandlePreviewClick(),
}));

const mockEmitShowCropper = jest.fn();

jest.mock('@core/app/stores/beambox-store', () => ({
  emitShowCropper: () => mockEmitShowCropper(),
}));

const mockClearSelection = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: () => mockClearSelection(),
}));

jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: jest.fn() }));
jest.mock('@core/helpers/locale-helper', () => ({ isNorthAmerica: false }));

const mockCanvasState = { mode: CanvasMode.Draw, mouseMode: 'select' };

jest.mock('@core/app/stores/canvas/utils/mouseMode', () => ({ setMouseMode: jest.fn() }));

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: typeof mockCanvasState) => unknown) => selector(mockCanvasState),
}));

const renderBar = () => render(<PreviewFloatingBar />);

// jsdom has no PointerEvent, so fireEvent.pointer* would drop pointerType and clientX/Y
class MockPointerEvent extends MouseEvent {
  pointerType: string;

  constructor(type: string, init: ConstructorParameters<typeof MouseEvent>[1] & { pointerType?: string } = {}) {
    super(type, init);
    this.pointerType = init.pointerType ?? '';
  }
}

describe('test PreviewFloatingBar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useScreenStore.setState({ isMobile: false });
    mockCanvasState.mode = CanvasMode.Draw;
    mockCanvasState.mouseMode = 'preview';
    useDocumentStore.setState({ workarea: 'fbm2' });
    setCameraPreviewState({
      isClean: false,
      isDrawing: false,
      isLiveMode: false,
      isPreviewMode: true,
      isStarting: false,
      pendingPreviewMode: undefined,
      pointPreview: undefined,
      previewMode: PreviewMode.REGION,
      supportedPreviewModes: [PreviewMode.REGION, PreviewMode.FULL_AREA],
    });
  });

  it('offers another manual capture only after success, with a touch exit on mobile', () => {
    setCameraPreviewState({ pointPreview: { deviceUuid: 'a', ready: false } });
    renderBar();

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select Preview Area' })).toBeDisabled();
    act(() => setCameraPreviewState({ pointPreview: { deviceUuid: 'a', ready: true } }));
    expect(screen.getByRole('status')).toHaveTextContent('Click to take another photo · Esc to finish');
    act(() => useScreenStore.setState({ isMobile: true }));
    expect(screen.getByRole('status')).toHaveTextContent('Tap to take another photo · × to finish');
    fireEvent.click(screen.getByRole('button', { name: 'End Preview' }));
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(1);
  });

  it('disarms point input before switching to a full-area camera', async () => {
    setCameraPreviewState({ pointPreview: { deviceUuid: 'a', ready: true } });
    renderBar();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Capture Whole Work Area' }));
    });

    expect(setMouseMode).toHaveBeenCalledWith('select');
    expect(mockSwitchPreviewMode).toHaveBeenCalledWith(PreviewMode.FULL_AREA);
    expect(mockHandlePreviewClick).toHaveBeenCalledTimes(1);
  });

  it('should render nothing outside preview', () => {
    mockCanvasState.mouseMode = 'select';
    setCameraPreviewState({ isPreviewMode: false });

    const { container } = renderBar();

    expect(container).toBeEmptyDOMElement();
  });

  it('should name camera buttons by what they do on beamo II', () => {
    const { container } = renderBar();

    const wholeArea = screen.getByRole('button', { name: 'Capture Whole Work Area' });
    const region = screen.getByRole('button', { name: 'Select Preview Area' });

    expect(wholeArea.id).toBe('wide-angle-camera');
    expect(wholeArea).not.toHaveAttribute('aria-pressed');
    expect(region.id).toBe('laser-head-camera');
    expect(region).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'Select Area for Precise Preview' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'End Preview' }).id).toBe('end-preview-mode');
    expect(container).toMatchSnapshot();
  });

  it('should name the laser-head camera button as a whole-area capture on Ador', () => {
    useDocumentStore.setState({ workarea: 'ado1' });
    setCameraPreviewState({ previewMode: PreviewMode.FULL_AREA, supportedPreviewModes: [PreviewMode.FULL_AREA] });
    renderBar();

    const button = screen.getByRole('button', { name: 'Capture Whole Work Area' });

    expect(button.id).toBe('laser-head-camera');
    expect(button).not.toHaveAttribute('aria-pressed');
    expect(screen.getByRole('button', { name: 'Live Feed' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('should show the precise button only when supported and mark the armed tool pressed', () => {
    setCameraPreviewState({
      previewMode: PreviewMode.PRECISE_REGION,
      supportedPreviewModes: [PreviewMode.REGION, PreviewMode.PRECISE_REGION],
    });
    renderBar();

    expect(screen.getByRole('button', { name: 'Select Area for Precise Preview' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Select Preview Area' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('should set the disabled attribute on unavailable buttons', () => {
    setCameraPreviewState({ isDrawing: true });
    renderBar();

    expect(screen.getByRole('button', { name: 'Capture Whole Work Area' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Select Preview Area' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'End Preview' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Select Preview Area' }));
    expect(mockHandlePreviewClick).not.toHaveBeenCalled();
  });

  it('stops after a rejected photo merge without starting another capture', async () => {
    setCameraPreviewState({ previewMode: PreviewMode.FULL_AREA });
    mockSwitchPreviewMode.mockRejectedValueOnce(new Error('mask failed'));
    renderBar();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Select Preview Area' }));
    });

    expect(alertCaller.popUpError).toHaveBeenCalledTimes(1);
    expect(mockHandlePreviewClick).not.toHaveBeenCalled();
  });

  it('should keep the click behaviour of each button', async () => {
    renderBar();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Capture Whole Work Area' }));
    });
    expect(mockSwitchPreviewMode).toHaveBeenCalledWith(PreviewMode.FULL_AREA);
    expect(mockHandlePreviewClick).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Clear Preview' }));
    expect(mockResetCoordinates).toHaveBeenCalledTimes(1);
    expect(mockClear).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'End Preview' }));
    expect(mockEndPreviewMode).toHaveBeenCalledTimes(1);
  });

  describe('touch long-press', () => {
    const originalPointerEvent = window.PointerEvent;

    beforeAll(() => {
      window.PointerEvent = MockPointerEvent as unknown as typeof PointerEvent;
    });
    afterAll(() => {
      window.PointerEvent = originalPointerEvent;
    });
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('should open the tooltip and swallow the click after a long-press', () => {
      renderBar();

      const button = screen.getByRole('button', { name: 'End Preview' });

      fireEvent.pointerDown(button, { clientX: 10, clientY: 10, pointerType: 'touch' });
      act(() => jest.advanceTimersByTime(LONG_PRESS_MS));
      expect(screen.getByRole('tooltip')).toHaveTextContent('End Preview');
      fireEvent.pointerUp(button, { pointerType: 'touch' });
      fireEvent.click(button);
      expect(mockEndPreviewMode).not.toHaveBeenCalled();

      // the next ordinary tap works again
      fireEvent.pointerDown(button, { pointerType: 'touch' });
      fireEvent.pointerUp(button, { pointerType: 'touch' });
      fireEvent.click(button);
      expect(mockEndPreviewMode).toHaveBeenCalledTimes(1);
    });

    it('should cancel the long-press when the finger moves', () => {
      renderBar();

      const button = screen.getByRole('button', { name: 'End Preview' });

      fireEvent.pointerDown(button, { clientX: 10, clientY: 10, pointerType: 'touch' });
      fireEvent.pointerMove(button, { clientX: 30, clientY: 10, pointerType: 'touch' });
      act(() => jest.advanceTimersByTime(LONG_PRESS_MS));
      fireEvent.pointerUp(button, { pointerType: 'touch' });
      fireEvent.click(button);
      expect(mockEndPreviewMode).toHaveBeenCalledTimes(1);
    });
  });
});

import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockPopUp = jest.fn();
const mockOpenMessage = jest.fn();
const mockUseImage = jest.fn();
const mockKonvaImage = jest.fn();
const mockConvert = jest.fn();
const mockStage = { batchDraw: jest.fn(), position: jest.fn(), scale: jest.fn(), size: jest.fn(), toCanvas: jest.fn() };

jest.mock(
  'use-image',
  () =>
    (...args: unknown[]) =>
      mockUseImage(...args),
);

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { WARNING: 'warning' },
}));

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));

const mockShortcuts: Record<string, () => void> = {};

jest.mock('@core/helpers/shortcuts', () => ({
  on: (keys: string[], handler: () => void) => {
    keys.forEach((key) => (mockShortcuts[key] = handler));

    return () => {};
  },
}));
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => () => {});
jest.mock('@core/helpers/hooks/useKeyDown', () => ({ useKeyDown: () => {} }));
jest.mock('@core/helpers/hooks/useMouseDown', () => ({ useMouseDown: () => {} }));
jest.mock('@core/helpers/hooks/konva/useKonvaCanvas', () => () => ({
  handleWheel: jest.fn(),
  handleZoom: jest.fn(),
  handleZoomByScale: jest.fn(),
  isDragging: false,
}));
jest.mock('@core/helpers/image-edit-panel/encodeCanvas', () => ({
  encodeCanvas: (...args: unknown[]) => mockConvert(...args),
}));
jest.mock('@core/helpers/image-edit-panel/handle-finish', () => jest.fn());

const mockSource = jest.fn();

jest.mock('./utils/brushMask', () => ({
  ...jest.requireActual('./utils/brushMask'),
  readWandSource: () => mockSource(),
}));
jest.mock('react-konva', () => ({
  Circle: () => null,
  Group: ({ children, ref }: React.ComponentProps<'div'>) => <div ref={ref}>{children}</div>,
  Image: () => <div data-testid="overlay" />,
  Layer: ({ children }: any) => <div>{children}</div>,
  Line: () => null,
  Stage: ({
    children,
    onMouseDown,
    ref,
  }: {
    children: React.ReactNode;
    onMouseDown: (event: unknown) => void;
    ref: React.Ref<unknown>;
  }) => {
    jest.requireActual('react').useImperativeHandle(ref, () => mockStage);

    return (
      <div
        data-testid="stage"
        onMouseDown={(evt) => {
          const stage = {
            getPointerPosition: () => ({ x: evt.clientX, y: evt.clientY }),
            position: () => ({ x: 100, y: 30 }),
            scaleX: () => 2,
          };

          onMouseDown({ evt, target: { getStage: () => stage } });
        }}
      >
        {children}
      </div>
    );
  },
}));
jest.mock('./components/KonvaImage', () => ({ image, ref }: { image?: HTMLImageElement; ref: React.Ref<unknown> }) => {
  mockKonvaImage(image);
  jest.requireActual('react').useImperativeHandle(ref, () => ({
    _getCachedSceneCanvas: () => ({ _canvas: {} }),
    isCached: () => true,
  }));

  return null;
});
jest.mock('./components/TopBar', () => ({ handleReset }: { handleReset: () => void }) => (
  <button onClick={handleReset}>Reset view</button>
));
jest.mock(
  './components/Sider',
  () =>
    ({
      handleComplete,
      onClose,
      setMode,
    }: {
      handleComplete: () => void;
      onClose: () => void;
      setMode: (value: string) => void;
    }) => (
      <>
        <button onClick={onClose}>back</button>
        <button onClick={handleComplete}>OK</button>
        <button onClick={() => setMode('magicWand')}>wand</button>
      </>
    ),
);
jest.mock('@core/app/widgets/FullWindowPanel/FullWindowPanel', () => ({ onClose, renderContents }: any) => (
  <div>
    <button onClick={onClose}>mobile-back</button>
    {renderContents()}
  </div>
));

import ImageEditPanel from './index';
import { useImageEditPanelStore } from './store';

describe('ImageEditPanel', () => {
  const onClose = jest.fn();
  const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  let resize: () => void;

  beforeAll(() => {
    global.ResizeObserver = class {
      constructor(callback: () => void) {
        resize = callback;
      }
      disconnect() {}
      observe() {}
      unobserve() {}
    } as any;
  });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockUseImage.mockReturnValue([undefined, 'loading']);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('passes the decoded original directly to Konva without a timer or full-resolution PNG conversion', () => {
    const decoded = new Image();

    mockUseImage.mockReturnValue([decoded, 'loaded']);
    render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);
    expect(mockUseImage).toHaveBeenCalledWith('blob:image', 'anonymous');
    expect(mockKonvaImage).toHaveBeenLastCalledWith(decoded);
    expect(mockConvert).not.toHaveBeenCalled();
  });

  it('fits the decoded image to the new viewport when resetting after resize', () => {
    const decoded = new Image();

    Object.defineProperties(decoded, { naturalHeight: { value: 800 }, naturalWidth: { value: 1200 } });
    mockUseImage.mockReturnValue([decoded, 'loaded']);

    const { getByTestId, getByText } = render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);
    const host = getByTestId('stage').parentElement!;

    Object.defineProperties(host, { clientHeight: { value: 500 }, clientWidth: { value: 660 } });
    fireEvent.click(getByText('Reset view'));
    expect(mockStage.scale).toHaveBeenLastCalledWith({ x: 0.5, y: 0.5 });
    expect(mockStage.position).toHaveBeenLastCalledWith(expect.objectContaining({ x: 30, y: 50 }));
  });

  it('refits on viewport changes without resizing an unchanged stage', () => {
    const decoded = new Image();

    Object.defineProperties(decoded, { naturalHeight: { value: 200 }, naturalWidth: { value: 300 } });
    mockUseImage.mockReturnValue([decoded, 'loaded']);

    const { getByTestId } = render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);
    const host = getByTestId('stage').parentElement!;

    Object.defineProperties(host, { clientHeight: { value: 416 }, clientWidth: { value: 1010 } });
    mockStage.size.mockClear();
    act(() => resize());
    expect(mockStage.position).toHaveBeenLastCalledWith({ x: 355, y: 108 });
    expect(mockStage.scale).toHaveBeenLastCalledWith({ x: 1, y: 1 });
    act(() => resize());
    expect(mockStage.size).toHaveBeenCalledTimes(1);
  });

  it('OK after undoing all edits leaves the original bitmap untouched', async () => {
    const target = document.createElementNS('http://www.w3.org/2000/svg', 'image');

    target.setAttribute('origImage', 'blob:original');
    document.body.append(target);
    mockUseImage.mockReturnValue([new Image(), 'loaded']);
    mockConvert.mockResolvedValue({ display: 'edited', original: 'new' });

    const { getByText } = render(<ImageEditPanel image={target} onClose={onClose} src="blob:original" />);

    act(() => {
      useImageEditPanelStore.getState().addLine({ points: [0, 0, 1, 1], strokeWidth: 1 });
      useImageEditPanelStore.getState().undo();
    });
    fireEvent.click(getByText('OK'));
    await act(async () => jest.advanceTimersByTimeAsync(100));
    target.remove();
    expect(mockConvert).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks before discarding a visible radius edit that has not blurred yet', () => {
    render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);
    act(() => useImageEditPanelStore.getState().setCornerRadius(42, false));
    act(() => mockShortcuts.Escape());
    expect(onClose).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });

  it('reports unreadable artwork and closes the editor', () => {
    mockUseImage.mockReturnValue([undefined, 'failed']);
    render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockConvert).not.toHaveBeenCalled();
  });

  it('samples in image coordinates, isolates drafts and only accepts primary clicks', () => {
    const source = new ImageData(4, 2);

    source.data.set([255, 0, 0, 255], 4);
    source.data.set([50, 0, 0, 255], 16);
    source.data.set([255, 0, 0, 255], 28);
    mockSource.mockReturnValue(source);

    const { getByTestId, getByText, queryByTestId } = render(
      <ImageEditPanel image={image} onClose={onClose} src="blob:image" />,
    );
    const stage = getByTestId('stage');
    const state = useImageEditPanelStore.getState;

    fireEvent.click(getByText('wand'));
    act(() => state().setWandPreview({ all: true }));
    fireEvent.mouseDown(stage, { button: 1, clientX: 107, clientY: 33 });
    expect(mockSource).not.toHaveBeenCalled();
    fireEvent.mouseDown(stage, { clientX: 107, clientY: 33 });
    expect(state().wandPreview?.selection?.sample).toBe(7);
    expect(getByTestId('overlay')).toBeInTheDocument();
    fireEvent.mouseDown(stage, { clientX: 103, clientY: 31 });
    expect(state().wandPreview?.selection?.excluded.size).toBe(1);
    expect(mockSource).toHaveBeenCalledTimes(1);
    fireEvent.mouseDown(stage, { clientX: 99, clientY: 31 });
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(state().wandPreview?.selection?.excluded.size).toBe(1);
    fireEvent.click(getByText('OK'));
    expect(state().history.index).toBe(0);
    act(() => mockShortcuts.Escape());
    expect(queryByTestId('overlay')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(mockPopUp).not.toHaveBeenCalled();
    fireEvent.mouseDown(stage, { clientX: 107, clientY: 33 });
    expect(state().history.index).toBe(1);
    expect(mockSource).toHaveBeenCalledTimes(2);
  });

  it('rejects a locked layer before trying to capture the view and keeps edits intact', () => {
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const target = document.createElementNS('http://www.w3.org/2000/svg', 'image');

    layer.append(target);
    layer.setAttribute('data-lock', 'true');

    const { getByText } = render(<ImageEditPanel image={target} onClose={onClose} src="blob:image" />);

    act(() => useImageEditPanelStore.getState().addLine({ points: [0, 0, 1, 1], strokeWidth: 1 }));
    fireEvent.click(getByText('OK'));
    expect(mockOpenMessage).toHaveBeenCalledWith({ content: 'Layer locked', level: 'warning' });
    expect(onClose).not.toHaveBeenCalled();
    expect(useImageEditPanelStore.getState().history.index).toBe(1);
  });

  it('closes right away when nothing was edited', () => {
    const { getByText } = render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);

    act(() => mockShortcuts.Escape());
    fireEvent.click(getByText('back'));
    fireEvent.click(getByText('mobile-back'));

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('asks before discarding edits, and only Discard closes the panel', () => {
    const { getByText } = render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);

    act(() => useImageEditPanelStore.getState().addLine({ points: [0, 0, 1, 1], strokeWidth: 1 }));

    for (const trigger of [() => mockShortcuts.Escape(), () => fireEvent.click(getByText('back'))]) {
      mockPopUp.mockClear();
      act(() => trigger());

      expect(onClose).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledTimes(1);

      const { buttonLabels, callbacks, message } = mockPopUp.mock.calls[0][0];

      expect(message).toBe('Discard changes to this image?');
      expect(buttonLabels).toEqual(['Discard', 'Keep editing']);

      callbacks[1]();
      expect(onClose).not.toHaveBeenCalled();
    }

    mockPopUp.mock.calls[0][0].callbacks[0]();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('treats undoing every edit as no edits', () => {
    render(<ImageEditPanel image={image} onClose={onClose} src="blob:image" />);

    act(() => {
      useImageEditPanelStore.getState().addLine({ points: [0, 0, 1, 1], strokeWidth: 1 });
      useImageEditPanelStore.getState().undo();
    });
    act(() => mockShortcuts.Escape());

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

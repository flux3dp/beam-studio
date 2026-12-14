import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();
const mockPreprocessByUrl = jest.fn();
const mockCalculateBase64 = jest.fn();
const mockHandleFinish = jest.fn();
const mockUseKonvaCanvas = jest.fn();
const mockUseNewShortcutsScope = jest.fn();
const mockShortcutsOn = jest.fn();
const mockUseStampMakerPanelStore = jest.fn();
const mockResetState = jest.fn();
const mockUndo = jest.fn();
const mockRedo = jest.fn();
const mockRead = jest.fn(() => document.createElement('canvas'));
const mockToDataURL = jest.fn(() => 'data:image/png;base64,test');

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: mockOpenNonstopProgress,
  popById: mockPopById,
}));

jest.mock('@core/app/widgets/FullWindowPanel/FullWindowPanel', () => {
  const { forwardRef } = jest.requireActual('react');

  return {
    __esModule: true,
    default: forwardRef(({ onClose, renderContents }: any, ref: any) => (
      <div data-testid="full-window-panel" ref={ref}>
        {renderContents && renderContents()}
        <button onClick={onClose}>Close</button>
      </div>
    )),
  };
});

jest.mock('@core/helpers/hooks/konva/useKonvaCanvas', () => mockUseKonvaCanvas);
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => mockUseNewShortcutsScope);
jest.mock('@core/helpers/image-edit-panel/preprocess', () => ({ preprocessByUrl: mockPreprocessByUrl }));
jest.mock('@core/helpers/image-edit-panel/calculate-base64', () => mockCalculateBase64);
jest.mock('@core/helpers/image-edit-panel/handle-finish', () => mockHandleFinish);
jest.mock('@core/helpers/shortcuts', () => ({ __esModule: true, default: { on: mockShortcutsOn } }));

jest.mock('./components/Sider', () => ({ handleComplete, onClose }: any) => (
  <div data-testid="sider">
    <button onClick={handleComplete}>Complete</button>
    <button onClick={onClose}>Close</button>
  </div>
));

jest.mock('./components/TopBar', () => ({ handleReset, handleZoomByScale, zoomScale }: any) => (
  <div data-testid="topbar">
    <button onClick={handleReset}>Reset</button>
    <button onClick={() => handleZoomByScale(1.2)}>Zoom In</button>
    <span>{`Zoom: ${zoomScale}`}</span>
  </div>
));

jest.mock('./components/KonvaImage', () => {
  const { forwardRef, useEffect, useImperativeHandle } = jest.requireActual('react');

  return {
    __esModule: true,
    default: forwardRef(({ filters, horizontalFlip, onSurfaceChange, src }: any, ref: any) => {
      useEffect(() => {
        if (src) onSurfaceChange({ flipHorizontal: horizontalFlip, read: mockRead });
      }, [filters, horizontalFlip, onSurfaceChange, src]);
      useImperativeHandle(ref, () => ({
        _getCachedSceneCanvas: () => ({
          context: { _context: { getImageData: jest.fn(() => new ImageData(100, 100)) } },
        }),
        isCached: () => true,
      }));

      return (
        <div data-testid="konva-image">
          <span>{`Filters: ${filters?.length || 0}`}</span>
          <span>{`Flip: ${horizontalFlip}`}</span>
          <span>{`Src: ${src}`.trim()}</span>
        </div>
      );
    }),
  };
});

jest.mock('react-konva', () => ({
  Layer: ({ children, ref }: any) => {
    const { useEffect } = jest.requireActual('react');

    useEffect(() => {
      if (ref && ref.current) {
        Object.assign(ref.current, {});
      }
    });

    return (
      <div data-testid="layer" ref={ref}>
        {children}
      </div>
    );
  },
  Stage: ({ children, pixelRatio, ref, ...props }: any) => {
    const { useEffect } = jest.requireActual('react');

    useEffect(() => {
      if (ref) {
        const mockStage = {
          batchDraw: jest.fn(),
          height: jest.fn(),
          position: jest.fn(),
          scale: jest.fn(),
          toDataURL: mockToDataURL,
          width: jest.fn(),
        };

        if (typeof ref === 'function') {
          ref(mockStage);
        } else if (ref.current !== undefined) {
          ref.current = mockStage;
        }
      }
    });

    return (
      <div data-pixel-ratio={pixelRatio} data-testid="stage" ref={ref} {...props}>
        {children}
      </div>
    );
  },
}));

jest.mock('./store', () => ({
  useStampMakerPanelStore: mockUseStampMakerPanelStore,
}));

import { redoShortcut } from '@core/app/constants/menuItems';
import StampMakerPanel from './index';

describe('test StampMakerPanel', () => {
  const mockOnClose = jest.fn();
  const mockImage = {
    getAttribute: jest.fn((attr) => {
      if (attr === 'data-shading') return 'true';

      if (attr === 'data-threshold') return '128';

      return null;
    }),
  } as unknown as SVGImageElement;

  beforeEach(() => {
    jest.clearAllMocks();

    mockUseStampMakerPanelStore.mockReturnValue({
      filters: [],
      horizontalFlip: false,
      lastBevelRadiusFilter: null,
      redo: mockRedo,
      resetState: mockResetState,
      undo: mockUndo,
    });

    mockUseKonvaCanvas.mockReturnValue({
      handleWheel: jest.fn(),
      handleZoom: jest.fn(),
      handleZoomByScale: jest.fn(),
      isDragging: false,
    });

    mockShortcutsOn.mockReturnValue(jest.fn());

    mockPreprocessByUrl.mockResolvedValue({
      blobUrl: 'blob://test',
      originalHeight: 100,
      originalWidth: 100,
    });

    mockCalculateBase64.mockResolvedValue('data:image/png;base64,processed');

    // Mock ResizeObserver
    global.ResizeObserver = jest.fn().mockImplementation(() => ({
      disconnect: jest.fn(),
      observe: jest.fn(),
    }));

    jest.useFakeTimers();

    // Mock div element dimensions
    Object.defineProperty(HTMLDivElement.prototype, 'clientHeight', { configurable: true, value: 600 });
    Object.defineProperty(HTMLDivElement.prototype, 'clientWidth', { configurable: true, value: 800 });
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('should render correctly', () => {
    const { container } = render(<StampMakerPanel image={mockImage} onClose={mockOnClose} src="test.png" />);

    expect(mockOpenNonstopProgress).toHaveBeenCalledWith({
      id: 'stamp-maker-init',
      message: 'Processing',
    });

    expect(container).toMatchSnapshot();
  });

  it('shows the original source beside local photo controls and leaves the editor mounted across modes', async () => {
    const { image_stamp, stamp } = i18n.lang.support;
    const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

    image.setAttribute('width', '360');
    image.setAttribute('height', '180');

    const { getByTestId } = render(<StampMakerPanel image={image} onClose={mockOnClose} src="photo.png" />);
    const stage = getByTestId('stage');
    const button = (name: string) => screen.getByRole('button', { name });

    expect(button(image_stamp.edit)).toHaveAttribute('aria-pressed', 'true');
    expect(button('3D')).toBeDisabled();
    expect(button(stamp.imprint)).toBeDisabled();
    await act(async () => jest.advanceTimersByTimeAsync(1000));

    fireEvent.click(button(stamp.photo));
    expect(screen.getByRole('img', { name: image_stamp.original })).toHaveAttribute('src', 'photo.png');
    expect(button(stamp.choose)).toBeVisible();
    expect(mockRead).not.toHaveBeenCalled();

    fireEvent.click(button('3D'));
    expect(screen.getByLabelText(stamp.drag)).toBeVisible();
    expect(mockRead).toHaveBeenCalledTimes(1);

    fireEvent.click(button(stamp.imprint));

    const ink = screen.getByRole('img', { name: stamp.ink });

    expect(ink).toHaveAttribute('width', '1024');
    expect(ink).toHaveAttribute('height', '512');
    expect(mockRead).toHaveBeenCalledTimes(2);

    fireEvent.click(button(image_stamp.edit));
    expect(getByTestId('stage')).toBe(stage);
    expect(stage.parentElement).toHaveAttribute('aria-hidden', 'false');
    expect(ink).toHaveAttribute('width', '0');
    expect(mockToDataURL).not.toHaveBeenCalled();
    expect(mockHandleFinish).not.toHaveBeenCalled();
  });

  it.each(['3d', 'photo', 'imprint'])(
    'captures only the original-resolution stage when completing from %s',
    async (mode) => {
      const image = document.createElementNS('http://www.w3.org/2000/svg', 'image');

      image.setAttribute('width', '400');
      image.setAttribute('height', '120');
      image.setAttribute('origImage', 'example.png');
      document.body.appendChild(image);
      mockUseStampMakerPanelStore.mockReturnValue({
        filters: [jest.fn()],
        horizontalFlip: true,
        lastBevelRadiusFilter: jest.fn(),
        redo: mockRedo,
        resetState: mockResetState,
        undo: mockUndo,
      });
      mockPreprocessByUrl.mockResolvedValue({ blobUrl: 'blob://test', originalHeight: 99, originalWidth: 301 });

      const { container } = render(<StampMakerPanel image={image} onClose={mockOnClose} src="example.png" />);

      try {
        await act(async () => jest.advanceTimersByTimeAsync(1000));
        fireEvent.click(container.querySelector('[data-mode="' + mode + '"]')!);
        expect(container.querySelector('[data-mode="' + mode + '"]')).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(screen.getByText('Complete'));
        await act(async () => jest.advanceTimersByTimeAsync(100));

        expect(mockToDataURL).toHaveBeenCalledWith({ height: 99, width: 301 });
        expect(mockCalculateBase64).toHaveBeenLastCalledWith('data:image/png;base64,test', true, 128, true);
        expect(mockHandleFinish).toHaveBeenCalledWith(
          image,
          'data:image/png;base64,test',
          'data:image/png;base64,processed',
          {
            'data-pwm': 1,
            'data-shading': 'true',
          },
        );
        expect(mockOnClose).toHaveBeenCalledTimes(1);
      } finally {
        image.remove();
      }
    },
  );

  it('should call resetState on unmount', () => {
    const { unmount } = render(<StampMakerPanel image={mockImage} onClose={mockOnClose} src="test.png" />);

    unmount();
    expect(mockResetState).toHaveBeenCalled();
  });

  it('should render Sider with complete button', () => {
    const { getByText } = render(<StampMakerPanel image={mockImage} onClose={mockOnClose} src="test.png" />);

    expect(getByText('Complete')).toBeInTheDocument();
  });

  it('should setup keyboard shortcuts', () => {
    render(<StampMakerPanel image={mockImage} onClose={mockOnClose} src="test.png" />);

    expect(mockShortcutsOn).toHaveBeenCalledWith(['Escape'], mockOnClose, { isBlocking: true });
    expect(mockShortcutsOn).toHaveBeenCalledWith(['Fnkey+z'], mockUndo, { isBlocking: true });
    expect(mockShortcutsOn).toHaveBeenCalledWith(redoShortcut, mockRedo, { isBlocking: true });
  });

  it('should handle zoom shortcuts', () => {
    const mockHandleZoomByScale = jest.fn();

    mockUseKonvaCanvas.mockReturnValue({
      handleWheel: jest.fn(),
      handleZoom: jest.fn(),
      handleZoomByScale: mockHandleZoomByScale,
      isDragging: false,
    });

    render(<StampMakerPanel image={mockImage} onClose={mockOnClose} src="test.png" />);

    expect(mockShortcutsOn).toHaveBeenCalledWith(['Fnkey-+', 'Fnkey-='], expect.any(Function), {
      isBlocking: true,
      splitKey: '-',
    });
    expect(mockShortcutsOn).toHaveBeenCalledWith(['Fnkey+-'], expect.any(Function), {
      isBlocking: true,
    });
  });

  it('should render TopBar with zoom controls', () => {
    const { getByText } = render(<StampMakerPanel image={mockImage} onClose={mockOnClose} src="test.png" />);

    expect(getByText('Reset')).toBeInTheDocument();
    expect(getByText('Zoom In')).toBeInTheDocument();
    expect(getByText(/Zoom:/)).toBeInTheDocument();
  });

  it('should pass correct props to components', () => {
    const { getByTestId } = render(<StampMakerPanel image={mockImage} onClose={mockOnClose} src="test.png" />);

    expect(getByTestId('sider')).toBeInTheDocument();
    expect(getByTestId('topbar')).toBeInTheDocument();
    expect(getByTestId('stage')).toBeInTheDocument();
    expect(getByTestId('layer')).toBeInTheDocument();
    expect(getByTestId('konva-image')).toBeInTheDocument();
  });

  it('should handle image with bevel filter correctly', () => {
    const mockBevelFilter = { name: 'BevelFilter' };

    mockUseStampMakerPanelStore.mockReturnValue({
      filters: [mockBevelFilter],
      horizontalFlip: false,
      lastBevelRadiusFilter: mockBevelFilter,
      redo: mockRedo,
      resetState: mockResetState,
      undo: mockUndo,
    });

    render(<StampMakerPanel image={mockImage} onClose={mockOnClose} src="test.png" />);

    expect(mockUseStampMakerPanelStore).toHaveBeenCalled();
  });

  it('should handle image without bevel filter', () => {
    mockUseStampMakerPanelStore.mockReturnValue({
      filters: [],
      horizontalFlip: false,
      lastBevelRadiusFilter: null,
      redo: mockRedo,
      resetState: mockResetState,
      undo: mockUndo,
    });

    render(<StampMakerPanel image={mockImage} onClose={mockOnClose} src="test.png" />);

    expect(mockUseStampMakerPanelStore).toHaveBeenCalled();
  });
});

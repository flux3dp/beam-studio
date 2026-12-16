import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import i18n from '@core/helpers/i18n';

import StampMakerPanel from './index';
import { renderStamp } from './raster';
import { decodeSource, stampCanvas, startStampTask } from './stampTask';
import { useStampMakerPanelStore } from './store';
import type { StampOptions } from './store/types';

const mockClose = jest.fn();
const mockFinish = jest.fn();
const mockShortcuts = jest.fn();
const mockZoom = jest.fn();
const mockTerminate = jest.fn();
const mockEncode = jest.fn(() => 'data:image/png;base64,stamp');
const mockStage = { batchDraw: jest.fn(), height: () => 600, position: jest.fn(), scale: jest.fn(), width: () => 800 };

jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => jest.fn());
jest.mock('@core/helpers/shortcuts', () => ({ on: (...args: unknown[]) => mockShortcuts(...args) }));
jest.mock('./commit', () => ({ commitStamp: (...args: unknown[]) => mockFinish(...args) }));
jest.mock('@core/helpers/hooks/konva/useKonvaCanvas', () => () => ({ handleZoomByScale: mockZoom }));
jest.mock(
  '@core/app/widgets/FullWindowPanel/FullWindowPanel',
  () =>
    ({ renderContents }: { renderContents: () => React.ReactNode }) =>
      renderContents(),
);
jest.mock('./workarea', () => ({ bedOverflow: () => [] }));
jest.mock('./stampTask', () => ({ decodeSource: jest.fn(), stampCanvas: jest.fn(), startStampTask: jest.fn() }));

jest.mock(
  './components/Sider',
  () =>
    ({
      disabled,
      growth,
      handleComplete,
      outputSize,
      warning,
    }: {
      disabled: boolean;
      growth?: string;
      handleComplete: () => void;
      outputSize: string;
      warning?: string;
    }) => (
      <div>
        <button disabled={disabled} onClick={handleComplete}>
          Apply stamp
        </button>
        <span>{outputSize}</span>
        <span>{growth}</span>
        {warning && <div role="alert">{warning}</div>}
      </div>
    ),
);
jest.mock('./components/TopBar', () => ({ handleReset }: { handleReset: () => void }) => (
  <button onClick={handleReset}>Fit</button>
));
jest.mock('react-konva', () => ({
  Image: ({ image }: { image: HTMLCanvasElement }) => (
    <span data-testid="pixels">{`${image.width} × ${image.height}`}</span>
  ),
  Layer: ({ children }: React.PropsWithChildren) => <div>{children}</div>,
  Rect: () => <span data-testid="original-extent" />,
  Stage: ({ children, ref }: React.PropsWithChildren & { ref: React.RefObject<unknown> }) => {
    jest.requireActual('react').useImperativeHandle(ref, () => mockStage, []);

    return <div data-testid="stage">{children}</div>;
  },
}));

const { image_stamp, stamp, stamp_ui } = i18n.lang.support;
const get = useStampMakerPanelStore.getState;
const button = (name: string) => screen.getByRole('button', { name });
const source = {
  mm: { height: 0.2, width: 0.4 },
  pixels: { height: 2, width: 4 },
  rgba: Uint8ClampedArray.from([0, 255, 255, 0, 0, 255, 255, 0].flatMap((v) => [v, v, v, 255])),
};

describe('image stamp editor', () => {
  let image: SVGImageElement;
  let publish: Parameters<typeof startStampTask>[1];
  let request: jest.Mock;
  const wait = async () => {
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => jest.advanceTimersByTimeAsync(90));
  };
  const open = () => {
    const selection = { element: image, matrix: new DOMMatrix(), original: 'photo.png', revision: 0 };

    return render(<StampMakerPanel image={image} onClose={mockClose} selection={selection} src="photo.png" />);
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockShortcuts.mockReturnValue(jest.fn());
    global.ResizeObserver = jest.fn().mockImplementation(() => ({ disconnect: jest.fn(), observe: jest.fn() }));
    image = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    for (const [key, value] of Object.entries({ height: '2', origImage: 'photo.png', width: '4', x: '20', y: '30' })) {
      image.setAttribute(key, value);
    }
    document.body.append(image);
    jest.mocked(decodeSource).mockResolvedValue(source);
    request = jest.fn((options: StampOptions) => publish(options, { raster: renderStamp(source, options) }));
    jest.mocked(startStampTask).mockImplementation((_, notify) => {
      publish = notify;

      return { close: mockTerminate, request };
    });
    jest
      .mocked(stampCanvas)
      .mockImplementation(({ pixels }) =>
        Object.assign(document.createElement('canvas'), pixels, { toDataURL: mockEncode }),
      );
  });

  afterEach(() => {
    image.remove();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('loads without blocking the panel, disables pending Apply and keeps editing mounted behind the three proofs', async () => {
    const { container } = open();

    expect(button('Apply stamp')).toBeDisabled();
    expect(button('3D')).toHaveAttribute('aria-pressed', 'true');
    expect(button(stamp_ui.imprint)).toBeDisabled();
    await wait();
    expect(button('Apply stamp')).toBeEnabled();
    expect(screen.getByText('1.2 × 1 mm')).toBeVisible();
    expect(screen.getByText(/↔ 0.4 mm \/ ↕ 0.4 mm/)).toBeVisible();
    expect(screen.getByTestId('pixels')).toHaveTextContent('12 × 10');
    expect(container).toMatchSnapshot();

    const stage = screen.getByTestId('stage');

    fireEvent.click(button(stamp.photo));
    expect(screen.getByRole('img', { name: stamp_ui.proof })).toBeVisible();
    fireEvent.click(button(image_stamp.original));
    expect(screen.getByRole('img', { name: image_stamp.original })).toHaveAttribute('src', 'photo.png');
    expect(button(stamp.choose)).toBeVisible();
    fireEvent.click(button(stamp_ui.imprint));

    const ink = screen.getByRole('img', { name: stamp.ink });

    expect(ink).toHaveAttribute('width', '1280');
    fireEvent.click(button(stamp_ui.artwork));
    expect(screen.getByTestId('stage')).toBe(stage);
    expect(stage.parentElement).toHaveAttribute('aria-hidden', 'false');
    expect(ink).toHaveAttribute('width', '0');
    expect(mockEncode).not.toHaveBeenCalled();
    expect(mockFinish).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it.each(['3D', stamp.photo, stamp_ui.imprint, stamp_ui.artwork])(
    'commits only the complete padded raster from %s',
    async (view) => {
      open();
      await wait();
      fireEvent.click(button(view));
      fireEvent.click(button('Apply stamp'));
      expect(mockEncode).toHaveBeenCalledWith('image/png');
      expect(mockFinish).toHaveBeenCalledWith(
        image,
        'data:image/png;base64,stamp',
        {
          'data-pwm': 1,
          'data-shading': 'true',
          height: 10,
          width: 12,
          x: 16,
          y: 26,
        },
        false,
        expect.objectContaining({ element: image }),
      );
      expect(mockClose).toHaveBeenCalledTimes(1);
    },
  );

  it('draws the original extent only as an optional guide on the engraving, separate from the PNG', async () => {
    open();
    await wait();
    fireEvent.click(button(stamp_ui.artwork));
    expect(screen.queryByTestId('original-extent')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: stamp_ui.original }));
    expect(screen.getByTestId('original-extent')).toBeVisible();
    fireEvent.click(button('Apply stamp'));
    expect(mockEncode).toHaveBeenCalledTimes(1);
    expect(mockFinish.mock.calls[0][2]).toMatchObject({ height: 10, width: 12 });
  });

  it('overlays an opt-in cut line without rerendering the bitmap or changing the PNG', async () => {
    open();
    await wait();
    fireEvent.click(button(stamp_ui.artwork));
    act(() => get().update({ cutLine: true }));
    await wait();
    expect(screen.getByText(stamp_ui.cut_layer)).toBeVisible();
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.click(button('Apply stamp'));
    expect(mockFinish).toHaveBeenCalledWith(image, expect.any(String), expect.anything(), true, expect.anything());
    expect(mockEncode).toHaveBeenCalledTimes(1);
  });

  it('respects a bitmap threshold and does not submit an old render when disabling the shoulder', async () => {
    image.setAttribute('data-threshold', '72');
    open();
    await wait();
    expect(get().options.threshold).toBe(72);
    act(() => get().update({ bevelRadius: 0 }));
    expect(button('Apply stamp')).toBeDisabled();
    fireEvent.click(button('Apply stamp'));
    expect(mockFinish).not.toHaveBeenCalled();
    await wait();
    fireEvent.click(button('Apply stamp'));
    expect(mockFinish).toHaveBeenCalledWith(image, expect.any(String), {}, false, expect.anything());
  });

  it('ignores work that finishes during the debounce after undoing to the last complete preview', async () => {
    open();
    await wait();
    request.mockImplementationOnce(() => {});
    act(() => get().update({ margin: 2 }));
    await wait();

    const pending = get().options;

    act(() => get().undo());
    expect(button('Apply stamp')).toBeEnabled();
    act(() => publish(pending, { raster: renderStamp(source, pending) }));
    expect(screen.getByTestId('pixels')).toHaveTextContent('12 × 10');
    expect(button('Apply stamp')).toBeEnabled();
    expect(stampCanvas).toHaveBeenCalledTimes(1);
  });

  it('blocks malformed geometry without discarding the original image', async () => {
    image.setAttribute('x', 'invalid');
    open();
    await wait();
    expect(screen.getByRole('alert')).toHaveTextContent(stamp_ui.failed);
    expect(button('Apply stamp')).toBeDisabled();
    expect(mockFinish).not.toHaveBeenCalled();
  });

  it('never applies to a changed source', async () => {
    open();
    await wait();
    image.setAttribute('origImage', 'another.png');
    fireEvent.click(button('Apply stamp'));
    expect(mockEncode).not.toHaveBeenCalled();
    expect(mockFinish).not.toHaveBeenCalled();
  });

  it('explains an invalid size, recovers on another setting and blocks blank images', async () => {
    request.mockImplementationOnce((options: StampOptions) => publish(options, { error: 'limit' }));
    open();
    await wait();
    expect(screen.getByRole('alert')).toHaveTextContent(stamp_ui.limit);
    expect(button('Apply stamp')).toBeDisabled();
    act(() => get().update({ bevelRadius: 0 }));
    await wait();
    expect(button('Apply stamp')).toBeEnabled();
    act(() => get().update({ widening: -1 }));
    await wait();
    expect(screen.getByRole('alert')).toHaveTextContent(stamp_ui.blank);
    expect(button('Apply stamp')).toBeDisabled();
  });

  it('keeps editing shortcuts, cancels settings and tears down the worker and shortcuts on close', async () => {
    const { unmount } = open();

    await wait();
    fireEvent.click(button(stamp_ui.artwork));
    fireEvent.click(button('Fit'));
    expect(mockStage.position).toHaveBeenCalledWith({ x: 400, y: 300 });
    act(() => get().update({ margin: 0.5 }));

    const handler = (key: string) => mockShortcuts.mock.calls.findLast(([keys]) => keys.includes(key))[1];

    act(() => handler('Fnkey+z')());
    expect(get().options.margin).toBe(0);
    handler('Fnkey-+')();
    expect(mockZoom).toHaveBeenCalledWith(1.2);
    handler('Escape')();
    expect(mockClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(mockTerminate).toHaveBeenCalled();
    expect(get().history.operations).toHaveLength(0);
    expect(mockFinish).not.toHaveBeenCalled();
  });
});

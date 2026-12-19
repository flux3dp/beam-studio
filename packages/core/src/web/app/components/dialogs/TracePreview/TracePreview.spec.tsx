import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import type { BatchCommand } from '@core/app/svgedit/history/history';
import type DraggableModal from '@core/app/widgets/DraggableModal';
import i18n from '@core/helpers/i18n';
import type { TraceOptions, TraceResult } from '@core/helpers/swiftray-trace';

const mockAddHistory = jest.fn();
const mockSelect = jest.fn();
const mockSelection = jest.fn();
const mockCreate = jest.fn();
const trace = jest.fn();
const dispose = jest.fn();

jest.mock('@core/app/stores/selectedElementStore', () => ({ useSelectedElementStore: { subscribe: () => jest.fn() } }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: mockAddHistory }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ checkGradient: jest.fn(), checkVector: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  getSelectedElements: mockSelection,
  selectOnly: mockSelect,
}));
jest.mock('@core/app/svgedit/selector', () => ({ getSelectorManager: () => ({ releaseSelector: jest.fn() }) }));
jest.mock('@core/app/svgedit/stl/sync', () => ({ collectStlObjects: () => [] }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/image-edit', () => ({}));
jest.mock('@core/helpers/hooks/useNewShortcutsScope', () => jest.fn());
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (svg: object) => void) => cb({ Canvas: { call: jest.fn() } }),
  getSVGCanvas: () => ({ call: jest.fn(), getNextId: () => 'traced' }),
}));
jest.mock('@core/helpers/swiftray-trace', () => ({
  createTraceSession: mockCreate,
  MAX_TRACE_PIXELS: 16_777_216,
  MAX_TRACE_SIDE: 32768,
}));
jest.mock(
  '@core/app/widgets/DraggableModal',
  () =>
    ({ children, okButtonProps, onCancel, onOk }: React.ComponentProps<typeof DraggableModal>) => (
      <div>
        {children}
        <button disabled={okButtonProps?.disabled} onClick={onOk} type="button">
          Apply
        </button>
        <button onClick={onCancel} type="button">
          Cancel
        </button>
      </div>
    ),
);

import { applyTrace, captureBitmap, placement } from '@core/helpers/swiftray-trace/bitmap';
import TracePreview from './TracePreview';

const result = { contours: 2, d: 'M10 10L10 90L80 90ZM20 40L40 60L20 60Z', segments: 4 };
const t = i18n.lang.trace_preview;
const decode = jest.fn();
const bitmap = { close: jest.fn(), height: 100, width: 300 };
const drawImage = jest.fn();
const getImageData = jest.fn();
const originalDecode = global.createImageBitmap;
let image: SVGImageElement;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockCreate.mockReturnValue({ dispose, trace });
  trace.mockResolvedValue(result);
  global.createImageBitmap = decode.mockResolvedValue(bitmap);
  getImageData.mockReturnValue({ data: new Uint8ClampedArray([255, 0, 0, 0]), height: 100, width: 300 });
  jest.spyOn(global, 'fetch').mockResolvedValue({ blob: async () => new Blob(), ok: true } as Response);
  jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({ drawImage, getImageData } as unknown as CanvasRenderingContext2D);
  window.svgedit.path = { removePath_: jest.fn() };
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };
  document.body.innerHTML = `<svg id="svg_defs"><defs/></svg>
    <svg id="svgcontent"><g class="layer" clip-path="url(#scene_mask)">
      <image id="image" width="600" height="300" x="90" y="30" href="data:image/png;base64,processed"
        transform="rotate(30 390 180) scale(-1 1)" data-shading="true" data-threshold="254" preserveAspectRatio="none"/>
      <circle id="next" r="30"/>
    </g></svg>`;
  image = document.querySelector('image')!;
  image.setAttribute('origImage', 'blob:original');
  mockSelection.mockReturnValue([image]);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  global.createImageBitmap = originalDecode;
});

const open = async (centerline = false) => {
  const onClose = jest.fn();
  const view = render(<TracePreview centerline={centerline} onClose={onClose} target={captureBitmap(image)} />);

  await act(async () => {});

  const apply = view.getByText('Apply');
  const overlay = () => view.container.querySelector('svg[viewBox="0 0 300 100"] path');

  return { ...view, apply, onClose, overlay };
};

const advance = () => act(async () => jest.advanceTimersByTimeAsync(110));

test('uses the singular contour label and keeps a panned center on zoom out', async () => {
  trace.mockResolvedValueOnce({ ...result, contours: 1 });

  const { getByLabelText, getByRole, getByText } = await open();

  await advance();
  expect(getByText('1 contour · 4 segments')).toBeInTheDocument();

  const viewport = getByRole('region');
  let left = 0;

  // Browsers cap scrollLeft as soon as the content gets smaller, before layout effects.
  Object.defineProperties(viewport, {
    clientWidth: { value: 300 },
    scrollLeft: {
      get: () =>
        Math.min(left, (Number.parseFloat((viewport.firstElementChild as HTMLElement).style.width) / 100 - 1) * 300),
      set: (value: number) => {
        left = value;
      },
    },
  });

  const zoomIn = getByLabelText(i18n.lang.global.editing.zoom_in);

  fireEvent.click(zoomIn);
  fireEvent.click(zoomIn);
  viewport.scrollLeft = 510;
  fireEvent.click(getByLabelText(i18n.lang.global.editing.zoom_out));
  expect(viewport.scrollLeft).toBe(180);
});

test('uses original pixels, coalesces changes and applies exactly the newest visible geometry in one undo step', async () => {
  let finish!: (value: TraceResult) => void;

  trace.mockImplementationOnce(() => new Promise<TraceResult>((resolve) => (finish = resolve)));

  const before = document.querySelector('#svgcontent')!.innerHTML;
  const { apply, getByLabelText, onClose, overlay } = await open();

  await advance();
  expect(fetch).toHaveBeenCalledWith('blob:original', expect.objectContaining({ signal: expect.any(AbortSignal) }));
  expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0);
  expect(getImageData).toHaveBeenCalledWith(0, 0, 300, 100);
  expect(mockCreate).toHaveBeenCalledWith(getImageData.mock.results[0].value);
  expect(trace).toHaveBeenCalledWith({ cutoff: 0, optimize: 0.2, smoothing: 1, speckle: 10, threshold: 128 });
  expect(apply).toBeDisabled();
  for (const value of ['100', '150', '170']) {
    fireEvent.change(getByLabelText(t.threshold, { selector: 'input' }), { target: { value } });
  }

  expect(overlay()).toBeNull();
  await advance();
  expect(trace).toHaveBeenCalledTimes(1);
  await act(async () => finish({ ...result, d: 'M1 2L3 4Z' }));
  expect(overlay()).toHaveAttribute('d', 'M1 2L3 4Z');
  expect(apply).toBeDisabled();
  await advance();
  expect(trace).toHaveBeenCalledTimes(2);
  expect(trace).toHaveBeenLastCalledWith(expect.objectContaining({ threshold: 170 }));
  expect(overlay()).toHaveAttribute('d', result.d);
  expect(apply).toBeEnabled();

  fireEvent.click(getByLabelText(t.fade));
  fireEvent.click(getByLabelText(i18n.lang.global.editing.zoom_in));
  await advance();
  expect(mockCreate).toHaveBeenCalledTimes(1);
  expect(trace).toHaveBeenCalledTimes(2);
  expect(document.querySelector('#svgcontent')!.innerHTML).toBe(before);

  fireEvent.click(apply);
  expect(onClose).toHaveBeenCalledTimes(1);

  const path = document.querySelector('#traced')!;

  expect(path).toHaveAttribute('d', result.d);
  expect(path).toHaveAttribute('transform', 'rotate(30 390 180) scale(-1 1) matrix(2 0 0 3 90 30)');
  expect(path.nextElementSibling?.id).toBe('next');
  expect(image.isConnected).toBe(false);
  expect(mockSelect).toHaveBeenCalledWith([path], true);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);

  const cmd = mockAddHistory.mock.calls[0][0] as BatchCommand;

  cmd.unapply();
  expect(document.querySelector('#svgcontent')!.innerHTML).toBe(before);
  cmd.apply();
  expect(document.querySelector('#traced')).toBe(path);
  expect(image.isConnected).toBe(false);
});

test('draws unfilled centerlines from the latest preview at the transformed bitmap position', async () => {
  const d = 'M10.5 3.5L98.5 3.5M20.5 30.5L40.5 30.5L30.5 50.5Z';

  trace.mockResolvedValue({ contours: 2, d, segments: 4 });

  const { apply, getByLabelText, getByText, overlay, queryByText } = await open(true);

  await advance();
  expect(mockCreate).toHaveBeenCalledWith(getImageData.mock.results[0].value, 'centerline');
  expect(trace).toHaveBeenCalledWith(expect.objectContaining({ optimize: 0.85, speckle: 2, threshold: 128 }));
  expect(queryByText(t.smoothing)).toBeNull();
  expect(getByText(t.centerline_replace)).toBeInTheDocument();
  expect(getByLabelText(t.centerline_simplify, { selector: 'input' })).toBeEnabled();
  expect(overlay()).toHaveAttribute('d', d);

  trace.mockRejectedValueOnce(new RangeError('too dense'));
  fireEvent.click(getByLabelText(i18n.lang.beambox.right_panel.object_panel.actions_panel.invert));
  expect(apply).toBeDisabled();
  await advance();
  expect(trace).toHaveBeenLastCalledWith(expect.objectContaining({ invert: true }));
  expect(getByText(t.centerline_too_dense)).toBeInTheDocument();
  expect(apply).toBeDisabled();
  trace.mockResolvedValueOnce({ contours: 0, d: '', segments: 0 });
  fireEvent.change(getByLabelText(t.threshold, { selector: 'input' }), { target: { value: '80' } });
  await advance();
  expect(getByText(t.centerline_empty)).toBeInTheDocument();
  expect(apply).toBeDisabled();
  fireEvent.click(getByText(i18n.lang.global.editing.reset));
  await advance();
  expect(mockCreate).toHaveBeenCalledTimes(1);
  expect(trace.mock.calls.at(-1)?.[0].invert).toBeFalsy();
  fireEvent.click(apply);

  const path = document.querySelector('#traced');

  expect(path).toHaveAttribute('d', d);
  expect(path).toHaveAttribute('fill', 'none');
  expect(path).toHaveAttribute('stroke', '#000000');
  expect(path).toHaveAttribute('vector-effect', 'non-scaling-stroke');
  expect(path).toHaveAttribute('transform', 'rotate(30 390 180) scale(-1 1) matrix(2 0 0 3 90 30)');
  expect(image.isConnected).toBe(false);
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
  mockAddHistory.mock.calls[0][0].unapply();
  expect(image.isConnected).toBe(true);
  expect(path?.isConnected).toBe(false);
});

const openAlpha = async () => {
  const target = captureBitmap(image);
  const canvas = document.createElement('canvas');
  const alpha = { canvas, image: { height: 100, width: 300 } as ImageData, target, threshold: 127 };
  const view = render(<TracePreview alpha={alpha} onClose={jest.fn()} target={target} />);

  await advance();

  return { ...view, alpha, apply: view.getByText('Apply') };
};

test('previews the prepared opacity mask and adds only its outer contours in one undoable operation', async () => {
  const before = document.querySelector('#svgcontent')!.innerHTML;
  const { alpha, apply, container, queryByText } = await openAlpha();

  expect(decode).not.toHaveBeenCalled();
  expect(container.querySelector('canvas')).toBe(alpha.canvas);
  expect(mockCreate).toHaveBeenCalledWith(alpha.image, 'outline');
  expect(trace).toHaveBeenCalledWith({ cutoff: 0, optimize: 0.2, smoothing: 1, speckle: 10, threshold: 127 });
  expect(container.querySelector('svg[viewBox="0 0 300 100"] path')).toHaveAttribute('d', result.d);
  expect(queryByText(t.threshold)).toBeNull();
  expect(queryByText(t.keep)).toBeNull();
  expect(mockAddHistory).not.toHaveBeenCalled();
  fireEvent.click(apply);
  expect(image.nextElementSibling).toHaveAttribute('d', result.d);
  expect(image.nextElementSibling).toHaveAttribute('transform', 'rotate(30 390 180) scale(-1 1) matrix(2 0 0 3 90 30)');
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
  mockAddHistory.mock.calls[0][0].unapply();
  expect(document.querySelector('#svgcontent')!.innerHTML).toBe(before);
});

test('an empty silhouette cannot be applied and does not suggest changing hidden controls', async () => {
  trace.mockResolvedValueOnce({ contours: 0, d: '', segments: 0 });

  const { apply, getByText } = await openAlpha();

  expect(getByText(t.outline_empty)).toBeInTheDocument();
  expect(apply).toBeDisabled();
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('100 ms traces keep updating during 360 ms of continuous slider input without superseding each other', async () => {
  trace.mockImplementation(
    ({ threshold }: TraceOptions) =>
      new Promise<TraceResult>((resolve) => {
        setTimeout(() => resolve({ ...result, d: `M${threshold} 0L1 1Z` }), 100);
      }),
  );

  const { apply, getByRole, overlay } = await open();
  const slider = getByRole('slider', { name: t.threshold });

  // jsdom has no layout or mouse page coordinates. Simulate one CSS pixel per brightness step.
  const mouse = (type: string, x: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientX: x });

    Object.defineProperty(event, 'pageX', { value: x });
    fireEvent(slider, event);
  };

  jest
    .spyOn(slider.closest('.ant-slider')!, 'getBoundingClientRect')
    .mockReturnValue({ height: 12, width: 255 } as DOMRect);
  mouse('mousedown', 128);
  for (let i = 1; i <= 36; i += 1) {
    mouse('mousemove', 128 + i);
    await act(async () => jest.advanceTimersByTimeAsync(10));
    expect(apply).toBeDisabled();

    // The first two frames finish while the slider is still moving.
    if (i === 14 || i === 26) {
      expect(overlay()).toHaveAttribute('d', i === 14 ? 'M132 0L1 1Z' : 'M144 0L1 1Z');
      expect(overlay()).toHaveAttribute('opacity', '0.4');
    }
  }

  expect(trace).toHaveBeenCalledTimes(3);
  mouse('mouseup', 164);
  await act(async () => jest.advanceTimersByTimeAsync(160));
  expect(trace.mock.calls.map(([options]) => options.threshold)).toEqual([132, 144, 156, 164]);
  expect(overlay()).toHaveAttribute('d', 'M164 0L1 1Z');
  expect(overlay()).toHaveAttribute('opacity', '1');
  expect(apply).toBeEnabled();
});

test('updates during continuous input, dims the previous trace and recovers from rejected settings', async () => {
  const { apply, getByLabelText, getByText, overlay } = await open();

  await advance();
  expect(overlay()).toHaveAttribute('opacity', '1');

  const input = getByLabelText(t.threshold, { selector: 'input' });
  const change = (value: number) => fireEvent.change(input, { target: { value: String(value) } });

  trace.mockResolvedValueOnce({ ...result, d: 'M2 3L4 6Z' });
  for (let i = 0; i < 4; i += 1) {
    change(130 + i);
    expect(apply).toBeDisabled();
    expect(overlay()).toHaveAttribute('d', result.d);
    expect(overlay()).toHaveAttribute('opacity', '0.4');
    await act(async () => jest.advanceTimersByTimeAsync(10));
  }

  expect(trace).toHaveBeenCalledTimes(2);
  expect(trace).toHaveBeenLastCalledWith(expect.objectContaining({ threshold: 133 }));
  expect(overlay()).toHaveAttribute('d', 'M2 3L4 6Z');
  trace.mockRejectedValueOnce(new Error('too many contours'));
  change(134);
  await advance();
  expect(apply).toBeDisabled();
  expect(getByText(t.failed)).toBeInTheDocument();
  change(135);
  await advance();
  expect(overlay()).toHaveAttribute('d', result.d);
  expect(mockCreate).toHaveBeenCalledTimes(1);
  expect(apply).toBeEnabled();
});

test('starts monochrome images at the saved threshold and can keep the image on the same layer', async () => {
  image.setAttribute('data-shading', 'false');
  image.setAttribute('data-threshold', '99');

  const { apply, getByLabelText } = await open();

  await advance();
  expect(trace).toHaveBeenCalledWith(expect.objectContaining({ threshold: 99 }));
  fireEvent.click(getByLabelText(t.keep));
  fireEvent.click(apply);
  expect(image.nextElementSibling?.id).toBe('traced');
  expect(mockAddHistory).toHaveBeenCalledTimes(1);
  mockAddHistory.mock.calls[0][0].unapply();
  expect(image.nextElementSibling?.id).toBe('next');
});

test('disables Apply immediately when a new request is pending, empty or invalidated by the source', async () => {
  const { apply, getByLabelText, getByText, overlay } = await open();

  await advance();
  expect(apply).toBeEnabled();
  trace.mockResolvedValueOnce({ contours: 0, d: '', segments: 0 });
  fireEvent.change(getByLabelText(t.speckle, { selector: 'input' }), { target: { value: '40' } });
  expect(apply).toBeDisabled();
  await advance();
  expect(overlay()).toBeNull();
  expect(getByText(t.empty)).toBeInTheDocument();
  expect(apply).toBeDisabled();
  fireEvent.click(getByText(i18n.lang.global.editing.reset));
  await advance();
  expect(apply).toBeEnabled();
  await act(async () => image.setAttribute('origImage', 'blob:replaced'));
  expect(apply).toBeDisabled();
  expect(getByText(t.changed)).toBeInTheDocument();
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('cancelling an in-flight job disposes the session and cannot change the document', async () => {
  const before = image.outerHTML;

  trace.mockReturnValueOnce(new Promise(() => {}));

  const { getByText, onClose, unmount } = await open();

  await advance();
  fireEvent.click(getByText('Cancel'));
  expect(onClose).toHaveBeenCalledTimes(1);
  unmount();
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(image.outerHTML).toBe(before);
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test('initialization errors and worker failures support retry with a clean session', async () => {
  mockCreate.mockImplementationOnce(() => {
    throw new Error('load');
  });

  const { apply, getByText } = await open();

  expect(apply).toBeDisabled();
  trace.mockRejectedValueOnce(new Error('worker'));
  await act(async () => fireEvent.click(getByText(i18n.lang.alert.retry)));
  await advance();
  expect(apply).toBeDisabled();
  await act(async () => fireEvent.click(getByText(i18n.lang.alert.retry)));
  await advance();
  expect(apply).toBeEnabled();
  expect(mockCreate).toHaveBeenCalledTimes(3);
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test.each([
  [4097, 4096],
  [32769, 10],
])('rejects %d × %d before allocating the pixel surface', async (width, height) => {
  decode.mockResolvedValueOnce({ ...bitmap, height, width });

  const { apply } = await open();

  expect(apply).toBeDisabled();
  expect(bitmap.close).toHaveBeenCalledTimes(1);
  expect(drawImage).not.toHaveBeenCalled();
  expect(mockCreate).not.toHaveBeenCalled();
});

test('shared placements never edit the source, and removing the last instance is reversible', () => {
  document.body.innerHTML = `<svg id="svg_defs"><defs><symbol id="shared" data-bitmap="1">
    <image href="data:image/png;base64,processed"/></symbol></defs></svg>
    <svg id="svgcontent"><g class="layer">
      <use id="a" data-bitmap="1" href="#shared" width="600" height="200"/>
      <use id="b" data-bitmap="1" href="#shared" width="300" height="100"/>
    </g></svg>`;

  const before = document.body.innerHTML;

  for (const element of document.querySelectorAll('use')) {
    mockSelection.mockReturnValue([element]);
    expect(document.getElementById('shared')).toBeTruthy();
    expect(applyTrace(captureBitmap(element), result.d, placement(element, bitmap), false)).toBe(true);
  }

  expect(document.getElementById('shared')).toBeNull();
  expect(mockAddHistory).toHaveBeenCalledTimes(2);
  mockAddHistory.mock.calls[1][0].unapply();
  mockAddHistory.mock.calls[0][0].unapply();
  expect(document.body.innerHTML).toBe(before);
});

test('guards selection and placement synchronously even before a mutation observer runs', () => {
  image.removeAttribute('preserveAspectRatio');
  expect(placement(image, bitmap)).toBe('rotate(30 390 180) scale(-1 1) matrix(2 0 0 2 90 80)');

  const target = captureBitmap(image);

  mockSelection.mockReturnValue([]);
  expect(applyTrace(target, result.d, 'matrix(2 0 0 2 90 80)', false)).toBe(false);
  mockSelection.mockReturnValue([image]);
  image.setAttribute('x', '20');
  expect(applyTrace(target, result.d, 'matrix(2 0 0 2 90 80)', false)).toBe(false);
  expect(mockAddHistory).not.toHaveBeenCalled();
});

test.each([' none ', 'none meet', 'none slice'])(
  'traces a stretched SVG frame with preserveAspectRatio="%s"',
  (aspect) => {
    image.setAttribute('preserveAspectRatio', aspect);
    expect(placement(image, bitmap)).toBe('rotate(30 390 180) scale(-1 1) matrix(2 0 0 3 90 30)');
  },
);

test('locking the image layer invalidates the visible preview before Apply', async () => {
  const { apply, getByText } = await open();

  await advance();
  expect(apply).toBeEnabled();
  await act(async () => image.parentElement!.setAttribute('data-lock', 'true'));
  expect(apply).toBeDisabled();
  expect(getByText(t.changed)).toBeInTheDocument();
  expect(dispose).toHaveBeenCalledTimes(1);
});

test('places pixel-valued coordinates and inline geometry without reading a layout matrix', () => {
  const read = jest.fn();

  image.removeAttribute('transform');
  image.setAttribute('x', '100px');
  image.setAttribute('y', '120px');
  image.style.width = '150px';
  Object.defineProperty(image, 'getScreenCTM', { value: read });
  expect(placement(image, bitmap)).toBe('matrix(0.5 0 0 3 100 120)');
  expect(read).not.toHaveBeenCalled();

  const target = captureBitmap(image);

  image.style.width = '120px';
  expect(target.isCurrent()).toBe(false);
});

test('uses an origin-aware transform relative to the parent and invalidates stale trace results', () => {
  image.setAttribute('transform', 'rotate(90)');
  image.setAttribute('transform-origin', '150 100');

  const local = { a: 0, b: 1, c: -1, d: 0, e: 250, f: -50 };
  const multiply = jest.fn(() => local);
  const inner = { ...local };

  Object.defineProperty(image.parentElement!, 'getScreenCTM', { value: () => ({ inverse: () => ({ multiply }) }) });
  Object.defineProperty(image, 'getScreenCTM', { value: () => inner });
  expect(placement(image, bitmap)).toBe('matrix(0 1 -1 0 250 -50) matrix(2 0 0 3 90 30)');
  expect(multiply).toHaveBeenCalledWith(inner);

  const target = captureBitmap(image);

  image.setAttribute('transform-origin', '0 0');
  expect(target.isCurrent()).toBe(false);
});

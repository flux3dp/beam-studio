import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import paper from 'paper';

import i18n from '@core/helpers/i18n';

import type { StampShape, StampState } from '../types';

const mockDisconnect = jest.fn();
const mockDraw = jest.fn();

jest.mock('../useStampStore', () => jest.requireActual('zustand').create(() => ({})));
jest.mock('@core/app/components/Generators/GeneratorDialog', () => ({
  PreviewHeading: ({ children, heading }: { children: React.ReactNode; heading: string }) => (
    <div>
      {heading}
      {children}
    </div>
  ),
}));
jest.mock('@core/app/components/common/StampPreview/model', () => ({
  ...jest.requireActual('@core/app/components/common/StampPreview/model'),
  renderModel: (...args: unknown[]) => mockDraw(...args),
}));

import useStampStore from '../useStampStore';

import { initialView } from '@core/app/components/common/StampPreview/model';
import type { Mode } from '@core/app/components/common/StampPreview/Modes';

import PaperProof from './PaperProof';
import StampPreview from './Preview';

function Preview() {
  const [mode, setMode] = React.useState<Mode>('design');

  return <StampPreview mode={mode} onChange={setMode} />;
}

const labels = i18n.lang.support.stamp;
const choose = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const file = new File(['photo'], 'reference.jpg', { type: 'image/jpeg' });
const selectFile = (photo: File) =>
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [photo] } });
const originalObserver = window.ResizeObserver;

beforeEach(() => {
  jest.clearAllMocks();
  paper.setup(document.createElement('canvas'));

  const cut = new paper.Path.Rectangle(new paper.Rectangle(5, 7, 120, 60));
  const shape: StampShape = { bounds: cut.bounds.clone(), cut, engrave: [], group: new paper.Group([cut]) };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  svg.appendChild(document.createElementNS(svg.namespaceURI, 'path'));
  useStampStore.setState({
    pendingTemplateId: null,
    previewSvg: svg,
    shape,
    sizeRatio: 3,
    state: { flipHorizontal: true } as StampState,
  });
});

afterEach(() => {
  window.ResizeObserver = originalObserver;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('updates the compact paper proof when the die orientation changes', () => {
  const enlarge = jest.fn();

  render(<PaperProof onEnlarge={enlarge} />);
  fireEvent.click(screen.getByRole('button', { name: labels.imprint }));
  expect(enlarge).toHaveBeenCalledTimes(1);

  const ink = screen.getByRole('img', { name: labels.ink }) as HTMLCanvasElement;

  expect(ink.width).toBe(256);
  expect(ink.getContext('2d')!.scale).toHaveBeenCalledWith(256 / 120, 128 / 60);
  act(() => useStampStore.setState({ state: { flipHorizontal: false } as StampState }));
  expect(ink.getContext('2d')!.scale).toHaveBeenLastCalledWith(-256 / 120, 128 / 60);
  act(() => useStampStore.setState({ pendingTemplateId: 'another' }));
  expect(screen.queryByRole('img')).toBeNull();
});

it('keeps the design SVG unmodified while the impression reacts to scale and mirror edits', () => {
  const { container } = render(<Preview />);

  expect(screen.getByRole('button', { name: labels.design })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('36.0 × 18.0 mm')).toBeVisible();
  expect(container.querySelector('.canvas svg')).not.toBe(useStampStore.getState().previewSvg!);
  choose(labels.imprint);

  const ink = screen.getByRole('img', { name: labels.ink }) as HTMLCanvasElement;

  expect(ink.getContext('2d')!.scale).toHaveBeenCalledWith(1024 / 120, 512 / 60);
  act(() => useStampStore.setState({ sizeRatio: 4, state: { flipHorizontal: false } as StampState }));
  expect(screen.getByText(/48.0 × 24.0/)).toBeVisible();
  expect(ink.getContext('2d')!.scale).toHaveBeenLastCalledWith(-1024 / 120, 512 / 60);
  choose(labels.design);
  expect(container.querySelector('.canvas svg path')).toBeInTheDocument();
  expect(useStampStore.getState().previewSvg!.getAttribute('width')).toBeNull();
});

it('coalesces rotation, resets the camera and stops drawing when leaving the die', () => {
  jest.useFakeTimers();
  window.ResizeObserver = jest.fn().mockImplementation(() => ({ disconnect: mockDisconnect, observe: jest.fn() }));
  render(<Preview />);
  choose('3D');

  const canvas = screen.getByLabelText(labels.drag);

  Object.defineProperties(canvas, { clientHeight: { value: 500 }, clientWidth: { value: 800 } });
  act(() => jest.advanceTimersByTime(40));
  expect(mockDraw).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(canvas, { key: 'ArrowLeft' });
  fireEvent.keyDown(canvas, { key: 'ArrowUp' });
  act(() => jest.advanceTimersByTime(40));
  expect(mockDraw).toHaveBeenCalledTimes(2);
  expect(mockDraw.mock.lastCall[2]).not.toEqual(initialView);
  choose(i18n.lang.global.editing.reset_view);
  act(() => jest.advanceTimersByTime(40));
  expect(mockDraw.mock.lastCall[2]).toEqual(initialView);
  fireEvent.keyDown(canvas, { key: 'ArrowDown' });
  choose(labels.design);
  act(() => jest.advanceTimersByTime(500));
  expect(mockDraw).toHaveBeenCalledTimes(3);
  expect(mockDisconnect).toHaveBeenCalledTimes(1);
});

it('follows only the captured pointer and retains its view through a stamp rebuild', () => {
  jest.useFakeTimers();
  window.ResizeObserver = jest.fn().mockImplementation(() => ({ disconnect: mockDisconnect, observe: jest.fn() }));
  render(<Preview />);
  choose('3D');

  const canvas = screen.getByLabelText(labels.drag);
  const pointer = (type: string, pointerId: number, x: number, y: number) => {
    const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y });

    fireEvent(canvas, Object.assign(event, { pointerId }));
  };

  Object.defineProperties(canvas, { clientHeight: { value: 900 }, clientWidth: { value: 3200 } });
  canvas.setPointerCapture = jest.fn();
  pointer('pointerdown', 7, 100, 100);
  pointer('pointermove', 9, 130, 60);
  pointer('pointermove', 7, 124, 116);
  pointer('lostpointercapture', 7, 124, 116);
  pointer('pointermove', 7, 180, 20);
  act(() => jest.advanceTimersByTime(40));
  expect(canvas.setPointerCapture).toHaveBeenCalledWith(7);
  expect(canvas).toHaveAttribute('width', '1440');
  expect(mockDraw.mock.lastCall[2]).toEqual({ pitch: initialView.pitch - 0.1, yaw: initialView.yaw + 0.15 });
  act(() => useStampStore.setState({ sizeRatio: 5 }));
  act(() => jest.advanceTimersByTime(40));
  expect(mockDraw.mock.lastCall[1].width).toBe(60);
  expect(mockDraw.mock.lastCall[2]).toEqual(mockDraw.mock.calls[0][2]);
});

describe('local reference', () => {
  it('keeps a bounded copy across views and removes it on demand', async () => {
    const image = Object.assign(document.createElement('canvas'), { close: jest.fn(), height: 1024, width: 4096 });

    jest.spyOn(window, 'createImageBitmap').mockResolvedValue(image);
    render(<Preview />);
    choose(labels.photo);
    selectFile(file);

    const photo = await screen.findByRole('img', { name: labels.reference });

    const next = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    next.setAttribute('viewBox', '0 0 145 145');
    act(() => useStampStore.setState({ previewSvg: next }));
    expect(document.querySelector('.canvas svg')).toHaveAttribute('viewBox', '0 0 145 145');
    expect(photo).toHaveAttribute('width', '2048');
    expect(photo).toHaveAttribute('height', '512');
    expect(image.close).toHaveBeenCalledTimes(1);
    choose(labels.design);
    expect(photo).not.toBeVisible();
    choose(labels.photo);
    expect(photo).toBeVisible();
    choose(labels.remove);
    expect(photo).not.toBeVisible();
    expect(photo).toHaveAttribute('width', '0');
  });

  it('rejects unsupported, oversized and undecodable images', async () => {
    const decode = jest.spyOn(window, 'createImageBitmap').mockRejectedValue(new Error('invalid photo'));

    render(<Preview />);
    choose(labels.photo);
    selectFile(new File([''], 'image.svg', { type: 'image/svg+xml' }));
    expect(screen.getByRole('alert')).toBeVisible();
    selectFile(
      Object.defineProperty(new File([''], 'big.png', { type: 'image/png' }), 'size', { value: 17 * 1024 ** 2 }),
    );
    expect(decode).not.toHaveBeenCalled();
    selectFile(file);
    await waitFor(() => expect(screen.getByRole('alert')).toBeVisible());
    expect(decode).toHaveBeenCalledTimes(1);
  });

  it('discards a late bitmap after the dialog closes', async () => {
    const image = Object.assign(document.createElement('canvas'), { close: jest.fn() });
    let finish!: (value: ImageBitmap) => void;

    jest.spyOn(window, 'createImageBitmap').mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );

    const { unmount } = render(<Preview />);

    choose(labels.photo);
    selectFile(file);
    unmount();
    finish(image);
    await waitFor(() => expect(image.close).toHaveBeenCalledTimes(1));
  });
});

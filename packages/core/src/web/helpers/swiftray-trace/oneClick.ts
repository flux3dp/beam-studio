import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progress from '@core/app/actions/progress-caller';
import i18n from '@core/helpers/i18n';
import { createOutlineMaskWorker } from '@core/helpers/image-edit-workers';

import { applyTrace, BitmapTooLargeError, captureBitmap, placement, readBitmap, type TraceBitmap } from './bitmap';
import { DEFAULT_SPECKLE_AREA } from './defaults';

import { createTraceSession, type TraceMode, type TraceSession } from '.';

interface Mask {
  image: ImageData;
  thresholds: number[];
}

// The histogram can scan millions of pixels. Transfer the private buffer both ways
// and release the mask worker before allocating the WASM heap.
const outlineMask = async (image: ImageData, noBackground: 'alpha' | boolean, signal: AbortSignal): Promise<Mask> => {
  const worker = createOutlineMaskWorker();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;

  try {
    return await new Promise<Mask>((resolve, reject) => {
      abort = () => reject(new Error('Outline preparation stopped'));
      signal.addEventListener('abort', abort, { once: true });
      timer = setTimeout(abort, 15_000);
      worker.onerror = abort;
      worker.onmessageerror = abort;
      worker.onmessage = (event: MessageEvent<Mask>) => resolve(event.data);
      worker.postMessage({ image, noBackground }, [image.data.buffer]);
    });
  } finally {
    clearTimeout(timer);

    if (abort) signal.removeEventListener('abort', abort);

    worker.terminate();
  }
};

export interface AlphaOutline {
  canvas: HTMLCanvasElement;
  image: ImageData;
  target: TraceBitmap;
  threshold: number;
}

// Decode only when the dropdown opens. Keep the original frame for the preview
// and pass its prepared mask directly to the existing outline session.
export const prepareAlphaOutline = async (element: SVGElement, signal: AbortSignal): Promise<AlphaOutline | null> => {
  const target = captureBitmap(element);

  if (!target.isCurrent()) throw new Error('Bitmap unavailable');

  const canvas = document.createElement('canvas');
  const pixels = await readBitmap(target, canvas, signal);

  if (signal.aborted || !target.isCurrent()) throw new Error('Bitmap changed');

  const { image, thresholds } = await outlineMask(pixels, 'alpha', signal);

  if (signal.aborted || !target.isCurrent()) throw new Error('Bitmap changed');

  return thresholds.length ? { canvas, image, target, threshold: thresholds[0] } : null;
};

// The menu can dispatch again before React mounts the first progress dialog.
let active: AbortController | undefined;

export const traceBitmap = async (element: SVGElement, mode: TraceMode, threshold = 128): Promise<void> => {
  const outline = mode === 'outline';
  const id = outline ? 'potrace' : 'vectorize-image';
  const target = captureBitmap(element);

  if (active || (!outline && threshold <= 0)) return;

  if (!target.isCurrent()) {
    alertCaller.popUp({ message: i18n.lang.beambox.right_panel.object_panel.actions_panel.bitmap_unavailable });

    return;
  }

  const controller = new AbortController();
  const { signal } = controller;
  let session: TraceSession | undefined;

  active = controller;
  progress.openNonstopProgress({
    id,
    message: i18n.lang.beambox.photo_edit_panel.processing,
    onCancel: () => {
      if (active !== controller) return;

      // NonStopProgress has already popped this dialog. A cancelled decode
      // may finish after the next invocation has opened one with the same id.
      active = undefined;
      controller.abort();
      session?.dispose();
    },
    showTips: true,
  });

  try {
    const pixels = await readBitmap(target, document.createElement('canvas'), signal);

    if (signal.aborted || !target.isCurrent()) return;

    const transform = placement(element, pixels);
    // Beam's monochrome threshold is strict. Swiftray accepts both endpoints.
    const { image, thresholds } = outline
      ? await outlineMask(pixels, ['1', 'true'].includes(element.getAttribute('data-no-bg') ?? ''), signal)
      : { image: pixels, thresholds: [Math.min(255, threshold - 1)] };

    if (signal.aborted || !target.isCurrent()) return;

    for (const high of thresholds) {
      session ??= createTraceSession(image, mode);

      const result = await session.trace({
        cutoff: 0,
        optimize: 0.2,
        smoothing: 1,
        speckle: DEFAULT_SPECKLE_AREA,
        threshold: high,
      });

      if (signal.aborted || !target.isCurrent()) return;

      if (!result.d) continue;

      applyTrace(target, result.d, transform, outline);

      return;
    }

    void MessageCaller.openMessage({
      content: outline ? i18n.lang.trace_preview.outline_empty : i18n.lang.trace_preview.empty,
      level: MessageLevel.INFO,
    });
  } catch (error) {
    if (!signal.aborted && target.isCurrent()) {
      const message =
        error instanceof BitmapTooLargeError
          ? i18n.lang.puzzle_generator.file_too_large
          : i18n.lang.trace_preview.failed;

      alertCaller.popUpError({ message });
    }
  } finally {
    if (active === controller) {
      active = undefined;
      session?.dispose();
      progress.popById(id);
    }
  }
};

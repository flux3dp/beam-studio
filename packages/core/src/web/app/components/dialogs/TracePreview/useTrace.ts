import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import {
  createTraceSession,
  type TraceOptions,
  type TraceResult,
  type TraceSession,
} from '@core/helpers/swiftray-trace';
import { BitmapTooLargeError, placement, readBitmap, type TraceBitmap } from '@core/helpers/swiftray-trace/bitmap';
import { DEFAULT_SPECKLE_AREA } from '@core/helpers/swiftray-trace/defaults';

interface ReadyTrace {
  height: number;
  session: TraceSession;
  transform: string;
  width: number;
}

type TraceError = 'centerline_too_dense' | 'changed' | 'failed' | 'too_large';

export const defaultOptions = (element: SVGElement, centerline = false): TraceOptions => {
  const threshold = Number.parseInt(element.getAttribute('data-threshold') ?? '', 10);
  const useThreshold = element.getAttribute('data-shading') !== 'true' && threshold >= 0 && threshold <= 255;

  return {
    cutoff: 0,
    optimize: centerline ? 0.85 : 0.2,
    smoothing: 1,
    speckle: centerline ? 2 : DEFAULT_SPECKLE_AREA,
    threshold: useThreshold ? threshold : 128,
  };
};

export const useTrace = (target: TraceBitmap, options: TraceOptions, outline?: ImageData, centerline = false) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState<ReadyTrace>();
  const [sourceError, setError] = useState<TraceError>();
  const [result, setResult] = useState<{ error?: TraceError; options: TraceOptions; trace?: TraceResult }>();
  const latest = useRef(options);

  useLayoutEffect(() => {
    latest.current = options;
  }, [options]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let session: TraceSession | undefined;
    const dispose = () => {
      if (signal.aborted) return;

      controller.abort();
      session?.dispose();
    };
    const verify = () => {
      if (target.isCurrent()) return true;

      setError('changed');
      dispose();

      return false;
    };
    const load = async () => {
      try {
        if (!verify()) return;

        const image = outline ?? (await readBitmap(target, canvas.current!, signal));

        if (signal.aborted || !verify()) return;

        const transform = placement(target.element, image);

        if (outline) session = createTraceSession(image, 'outline');
        else if (centerline) session = createTraceSession(image, 'centerline');
        else session = createTraceSession(image);

        setReady({ height: image.height, session, transform, width: image.width });
      } catch (err) {
        if (!signal.aborted) setError(err instanceof BitmapTooLargeError ? 'too_large' : 'failed');
      }
    };

    const observer = new MutationObserver(verify);

    observer.observe(target.element, { attributes: true });
    // The selection may stay unchanged while a parent or its layer is locked.
    for (let parent = target.element.parentElement; parent instanceof SVGElement; parent = parent.parentElement) {
      observer.observe(parent, { attributeFilter: ['class', 'data-lock'], childList: true });
    }

    if (target.source && target.source !== target.element) observer.observe(target.source, { attributes: true });

    const unsubscribe = useSelectedElementStore.subscribe(verify);

    void load();

    return () => {
      unsubscribe();
      observer.disconnect();
      dispose();
    };
  }, [attempt, centerline, outline, target]);

  // Sending new settings while the worker is busy would supersede every slow
  // trace during a drag. Finish one frame, then sample the newest settings.
  const pending = result?.options !== options;

  useEffect(() => {
    if (!ready || sourceError || !pending) return;

    let active = true;
    let busy = false;
    let sent: TraceOptions | undefined;
    const timer = setInterval(async () => {
      const next = latest.current;

      if (busy || sent === next) return;

      busy = true;
      sent = next;

      try {
        const trace = await ready.session.trace(next);

        if (active) setResult({ options: next, trace });
      } catch (err) {
        // A rejected trace belongs only to those settings. Another adjustment can succeed.
        if (active) {
          const error = centerline && err instanceof RangeError ? 'centerline_too_dense' : 'failed';

          setResult({ error, options: next });
        }
      } finally {
        busy = false;
      }
    }, 40);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [centerline, pending, ready, sourceError]);

  const retry = () => {
    setError(undefined);
    setReady(undefined);
    setResult(undefined);
    setAttempt((value) => value + 1);
  };

  // Keep a dimmed last result for visual continuity. Only a result for the exact
  // current request, including A → B → A gestures, is eligible for Apply.
  const error = sourceError ?? (pending ? undefined : result?.error);
  const overlay = !error && result?.trace?.d;
  const trace = !error && !pending ? result?.trace : undefined;

  return { canvas, error, overlay, ready, retry, setError, trace };
};

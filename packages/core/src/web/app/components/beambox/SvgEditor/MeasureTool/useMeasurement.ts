import { useLayoutEffect, useState } from 'react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import type { Hit, Mark } from './geometry';
import { findHit, indexArtwork } from './geometry';
import styles from './index.module.scss';

export interface Reading extends Hit {
  screen: DOMMatrix;
  start?: Mark;
}

const canvasEvents = eventEmitterFactory.createEventEmitter('canvas');

export function useMeasurement(viewport: HTMLElement) {
  const [reading, setReading] = useState<null | Reading>(null);

  useLayoutEffect(() => {
    const area = document.getElementById('workarea')!;
    const canvas = document.getElementById('svgcanvas')!;
    const content = document.querySelector<SVGSVGElement>('#svgcontent');

    if (!content || !area || !canvas) return;

    let artwork: ReturnType<typeof indexArtwork> | undefined;
    let start: Mark | undefined;
    let pointer: PointerEvent | undefined;
    let free = false;

    const clear = () => {
      if (pointer && canvas.hasPointerCapture(pointer.pointerId)) canvas.releasePointerCapture(pointer.pointerId);

      pointer = undefined;
      start = undefined;
      setReading(null);
    };

    // Zoom and scroll may both change under a stationary pointer. Keep the
    // anchor in drawing units and re-project it with the latest screen matrix.
    const update = (begin = false) => {
      if (!pointer) return;

      const ctm = content.getScreenCTM();

      if (!ctm || !ctm.a || !content.isConnected) return clear();

      // In Chromium getScreenCTM may still return an SVGMatrix, whose inverse
      // has no transformPoint method. Copy the coefficients into a DOMMatrix.
      const matrix = DOMMatrix.fromMatrix(ctm);
      const inverse = matrix.inverse();
      const { x, y } = inverse.transformPoint({ x: pointer.clientX, y: pointer.clientY });
      const hit: Hit = free
        ? { mark: { kind: 'free', x, y } }
        : findHit((artwork ??= indexArtwork(content, inverse)), { x, y }, inverse, !start && !begin);

      if (begin) start = hit.mark;

      const rect = viewport.getBoundingClientRect();
      const screen = new DOMMatrix().translate(-rect.left, -rect.top).multiply(matrix);

      setReading({ ...hit, screen, start });
    };

    const refresh = () => update();
    const onPointer = (event: PointerEvent) => {
      if (!event.isPrimary || (start && event.pointerId !== pointer?.pointerId)) return;

      const begin = event.type === 'pointerdown';

      if (!start && (useCanvasStore.getState().spaceKey || (begin ? event.button !== 0 : event.buttons !== 0))) {
        clear();

        return;
      }

      if (begin) {
        event.preventDefault();
        event.stopPropagation();
        canvas.setPointerCapture(event.pointerId);
      }

      pointer = event;
      free = event.altKey;
      update(begin);
    };
    const onEnd = (event: PointerEvent) => {
      if (event.pointerId === pointer?.pointerId) clear();
    };
    const onLeave = () => {
      if (!start) clear();
    };
    const onAlt = (event: KeyboardEvent) => {
      if (event.key !== 'Alt') return;

      free = event.altKey;
      refresh();
    };

    // Keep the legacy mouse and touch dispatchers away from grips and artwork.
    // The ordinary pan gestures and the canvas wheel listener still run.
    const stopDrawing = (event: MouseEvent) => {
      if (event.button === 0 && !useCanvasStore.getState().spaceKey) event.stopPropagation();
    };
    const stopTouch = (event: TouchEvent) => event.stopPropagation();
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };

    area.classList.add(styles.measuring);
    area.addEventListener('pointerdown', onPointer, options);
    area.addEventListener('pointermove', onPointer, options);
    area.addEventListener('pointerup', onEnd, options);
    area.addEventListener('pointercancel', onEnd, options);
    area.addEventListener('lostpointercapture', onEnd, options);
    area.addEventListener('pointerleave', onLeave, options);
    area.addEventListener('mousedown', stopDrawing, options);
    area.addEventListener('dblclick', stopDrawing, options);
    area.addEventListener('touchstart', stopTouch, options);
    area.addEventListener('scroll', refresh, options);
    window.addEventListener('keydown', onAlt, options);
    window.addEventListener('keyup', onAlt, options);
    window.addEventListener('blur', clear, options);
    canvasEvents.on('zoom-changed', refresh);

    const invalidate = () => {
      artwork = undefined;
      clear();
    };
    const unsubscribe = useLayerStore.subscribe((state) => state.layers, invalidate);
    // Import and undo can swap #svgcontent itself. Its own observer cannot
    // see that removal, so watch its parent too and let unmount release the drag.
    const root = content.parentNode!;
    const observer = new MutationObserver((mutations) => {
      if (content.parentNode !== root) {
        if (useCanvasStore.getState().mouseMode === 'measure') useCanvasStore.setState({ mouseMode: 'select' });

        return;
      }

      // Ignore sibling overlays and zoom writes to the width and position of #svgcontent.
      if (mutations.some((m) => m.target !== root && (m.target !== content || m.type === 'childList'))) invalidate();
    });

    observer.observe(root, { childList: true });
    observer.observe(content, { attributes: true, childList: true, subtree: true });

    const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(refresh);

    resize?.observe(viewport);

    return () => {
      controller.abort();
      area.classList.remove(styles.measuring);
      canvasEvents.off('zoom-changed', refresh);
      unsubscribe();
      observer.disconnect();
      resize?.disconnect();
      clear();
    };
  }, [viewport]);

  return reading;
}

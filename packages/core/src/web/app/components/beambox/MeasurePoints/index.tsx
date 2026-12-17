import React from 'react';

import { createRoot } from 'react-dom/client';

import { usePreparingJob } from '@core/app/actions/beambox/export/GoButton/preparingJob';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { isMobile } from '@core/app/stores/screenStore';
import { isSymbolEditing, useSymbolEditStore } from '@core/app/svgedit/symbolDef/editMode/store';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import i18n from '@core/helpers/i18n';

import { collectAnchors, pickPoint, project, samePoint, screenMatrix } from './geometry';
import type { PickedPoint, Point } from './geometry';
import styles from './MeasurePoints.module.scss';
import { isMeasuring, registerMeasurePoints, stopMeasurePoints } from './openState';
import Overlay from './Overlay';

export { isMeasuring, stopMeasurePoints };

function canMeasure() {
  const { mode, mouseMode } = useCanvasStore.getState();
  const { isPreviewMode, isStarting } = useCameraPreviewStore.getState();

  return (
    mode === CanvasMode.Draw &&
    mouseMode === 'select' &&
    !isMobile() &&
    !usePreparingJob.getState() &&
    !isPreviewMode &&
    !isStarting &&
    !isInnerEngravingActive() &&
    !isSymbolEditing()
  );
}

const directions: Record<string, Point> = {
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
};

const consume = (event: Event) => {
  event.preventDefault();
  event.stopPropagation();
};

export function startMeasurePoints() {
  const area = document.getElementById('workarea');
  const viewport = document.getElementById('workarea-container');
  const canvas = document.getElementById('svgcanvas');
  const content = document.querySelector<SVGSVGElement>('#svgcontent');

  if (!area || !canvas || !content || !viewport || isMeasuring() || !canMeasure()) return;

  // A transparent hit surface inside the scrollable canvas keeps its native wheel handler.
  // Put the drawing and controls in the stationary viewport, outside the project's SVG tree.
  const surface = document.createElement('div');
  const host = document.createElement('div');

  surface.className = styles.surface;
  surface.id = 'measure-points-surface';
  surface.tabIndex = 0;
  surface.setAttribute('role', 'group');
  surface.setAttribute('aria-label', i18n.lang.measure_points.menu);
  canvas.append(surface);
  host.id = 'measure-points';
  host.className = styles.overlay;
  viewport.append(host);

  const root = createRoot(host);
  const focus = () => surface.focus({ preventScroll: true });
  let anchors: Point[] | undefined;
  let a: PickedPoint | undefined;
  let b: PickedPoint | undefined;
  let cursor: Point | undefined;
  let keyboard: 'ambiguous' | PickedPoint | undefined;
  let tied: Point[] = [];
  let different = false;
  let space = false;
  let pan: Point | undefined;

  function restart() {
    a = b = cursor = undefined;
    keyboard = undefined;
    different = false;
    focus();
    update();
  }

  const update = (pick = false) => {
    const matrix = screenMatrix(content);
    const bounds = viewport.getBoundingClientRect();

    if (matrix && !anchors) anchors = collectAnchors(content, matrix);

    if (matrix && keyboard && keyboard !== 'ambiguous') {
      const { x, y } = project(matrix, keyboard);

      if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) keyboard = undefined;
    }

    const hovered = !b && cursor && matrix && anchors ? pickPoint(anchors, matrix, cursor) : keyboard;
    const point = hovered === 'ambiguous' ? undefined : hovered;

    if (matrix && pick && point && !b) {
      if (!a) {
        a = point;
        // Keyboard navigation starts at the chosen anchor, even if the click was a few pixels away.
        cursor = keyboard = undefined;
      } else if (samePoint(a, point)) {
        different = true;
      } else {
        b = point;
      }
    }

    const error = !matrix ? 'unavailable' : hovered === 'ambiguous' ? 'ambiguous' : different ? 'different' : undefined;

    root.render(
      <Overlay a={a} b={b} bounds={bounds} error={error} hover={point} matrix={matrix} onRestart={restart} />,
    );
  };

  const move = (key: string) => {
    const matrix = screenMatrix(content);

    if (!matrix || !anchors || b) return;

    const { bottom, left, right, top } = viewport.getBoundingClientRect();
    // A centered rectangle can tie on all four initial moves. A second
    // direction (e.g. right, then up) chooses among the tied corners.
    const resolving = keyboard === 'ambiguous';
    const current = keyboard === 'ambiguous' ? undefined : (keyboard ?? a);
    const origin = cursor ?? (current ? project(matrix, current) : { x: (left + right) / 2, y: (top + bottom) / 2 });
    const direction = directions[key];
    const candidates: Point[] = [];
    let nearest = Infinity;

    for (const anchor of resolving ? tied : anchors) {
      const { x, y } = project(matrix, anchor);

      if (x < left || y < top || x > right || y > bottom) continue;

      const dx = x - origin.x;
      const dy = y - origin.y;
      const along = dx * direction.x + dy * direction.y;

      if (!resolving && along <= 0) continue;

      const score = resolving ? -along : dx * dx + dy * dy;

      if (Math.abs(score - nearest) < 1e-7) {
        if (!samePoint(candidates[0], anchor)) candidates.push(anchor);
      } else if (score < nearest) {
        nearest = score;
        candidates.length = 0;
        candidates.push(anchor);
      }
    }

    if (candidates.length) {
      tied = candidates;
      keyboard = candidates.length > 1 ? 'ambiguous' : { ...candidates[0], snapped: true };
      cursor = undefined;
    } else if (resolving) {
      keyboard = undefined;
    }

    different = false;
    update();
  };

  const onKey = (event: KeyboardEvent) => {
    const { key, target } = event;
    const onButton = target instanceof HTMLButtonElement && host.contains(target);

    if (onButton && (key === 'Enter' || key === ' ')) {
      event.stopPropagation();

      return;
    }

    consume(event);

    if (key === 'Escape') {
      stopMeasurePoints();
    } else if (key === ' ') {
      // The normal space-pan handler changes style.cursor on every artwork group.
      space = true;
      surface.style.cursor = 'grab';
    } else if (key === 'Tab') {
      const stops = [surface, ...host.querySelectorAll<HTMLButtonElement>('button:enabled')];
      const index = stops.findIndex((element) => element === document.activeElement);

      stops[(index + stops.length + (event.shiftKey ? -1 : 1)) % stops.length].focus({ preventScroll: true });
    } else if (key === 'Enter' && !event.repeat) {
      update(true);
    } else if (Object.hasOwn(directions, key)) {
      move(key);
    }
  };

  const endPan = () => {
    pan = undefined;
    surface.style.cursor = space ? 'grab' : '';
  };
  const releaseSpace = () => {
    space = false;
    endPan();
  };
  const onMouse = (event: MouseEvent) => {
    consume(event);

    const pick = event.type === 'mousedown';
    const next = { x: event.clientX, y: event.clientY };

    if (pick && (event.button === 1 || (space && event.button === 0))) {
      pan = next;
      cursor = keyboard = undefined;
      different = false;
      surface.style.cursor = 'grabbing';
      update();

      return;
    }

    if (pan && event.type === 'mousemove') {
      area.scrollLeft += pan.x - next.x;
      area.scrollTop += pan.y - next.y;
      pan = next;

      return;
    }

    if (b || space || (event.type !== 'mousemove' && (!pick || event.button !== 0))) return;

    if (pick) focus();

    cursor = next;
    keyboard = undefined;
    different = false;
    update(pick);
  };
  const leave = () => {
    cursor = undefined;
    update();
  };
  const outside = (event: PointerEvent) => {
    if (event.target instanceof Node && !area.contains(event.target) && !host.contains(event.target)) {
      stopMeasurePoints();
    }
  };
  const redraw = () => {
    if (!content.isConnected || !surface.isConnected || !host.isConnected) {
      stopMeasurePoints();

      return;
    }

    update();
  };
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };

  for (const name of ['mousedown', 'mousemove', 'mouseup', 'dblclick', 'contextmenu', 'click'] as const) {
    area.addEventListener(name, onMouse, options);
  }
  area.addEventListener('touchstart', consume, { ...options, passive: false });
  area.addEventListener('mouseleave', leave, { signal: controller.signal });
  area.addEventListener('scroll', redraw, options);
  window.addEventListener('pointerdown', outside, options);
  window.addEventListener('keydown', onKey, options);
  window.addEventListener(
    'mouseup',
    (event) => {
      if (!(event.buttons & 4)) endPan();
    },
    options,
  );
  window.addEventListener('blur', releaseSpace, options);
  window.addEventListener(
    'keyup',
    (event) => {
      if (space && event.key === ' ') {
        consume(event);
        releaseSpace();
      }
    },
    options,
  );
  window.addEventListener('paste', consume, options);
  window.addEventListener('cut', consume, options);
  window.addEventListener('hashchange', stopMeasurePoints, options);
  window.addEventListener('resize', redraw, options);

  const observer = new MutationObserver((records) => {
    // The root's x/y/width/height change on zoom. Hover highlights also write layer opacity
    // and cursors. Keep the reading if the artwork remains visible and its anchors did not move.
    const edits = records.filter((record) => record.target !== content || record.type === 'childList');

    if (edits.some((record) => !['opacity', 'style'].includes(record.attributeName ?? ''))) {
      stopMeasurePoints();

      return;
    }

    if (edits.length && anchors) {
      const previous = anchors;
      const matrix = screenMatrix(content);
      const current = matrix && collectAnchors(content, matrix);

      if (
        !current ||
        current.length !== previous.length ||
        current.some((point, i) => !samePoint(previous[i], point))
      ) {
        stopMeasurePoints();

        return;
      }
    }

    redraw();
  });

  observer.observe(content, { attributes: true, childList: true, subtree: true });

  // Removing the document itself does not notify an observer inside its subtree.
  const detach = new MutationObserver(() => {
    if (!content.isConnected || !surface.isConnected || !host.isConnected) stopMeasurePoints();
  });

  for (let parent = content.parentElement; parent; parent = parent.parentElement) {
    detach.observe(parent, { childList: true });
  }

  const resize = new ResizeObserver(redraw);

  resize.observe(viewport);

  const guard = () => {
    if (!canMeasure()) stopMeasurePoints();
  };
  const subscriptions = [
    useCanvasesStore.subscribe((state) => state.activeCanvasId, stopMeasurePoints),
    useCanvasStore.subscribe(guard),
    usePreparingJob.subscribe(guard),
    useSymbolEditStore.subscribe(guard),
    useCameraPreviewStore.subscribe(guard),
    useDocumentStore.subscribe(guard),
  ];

  registerMeasurePoints(() => {
    controller.abort();
    observer.disconnect();
    detach.disconnect();
    resize.disconnect();
    subscriptions.forEach((unsubscribe) => unsubscribe());

    const restore = document.activeElement === surface || host.contains(document.activeElement);

    root.unmount();
    host.remove();
    surface.remove();

    if (restore) area.focus({ preventScroll: true });
  });

  focus();
  update();
}

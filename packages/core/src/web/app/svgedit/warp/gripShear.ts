import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

import { beginWarp, cancelWarp, useWarpDraft } from './draft';
import type { Point } from './utils/field';
import { edgeShear, identityMatrix } from './utils/shear';

export function startGripShear(
  event: PointerEvent,
  element: SVGElement,
  grip: SVGCircleElement,
  opposite: SVGCircleElement,
) {
  if (!event.isPrimary || event.button !== 0 || useCanvasStore.getState().spaceKey) return;

  const canvas = document.querySelector<SVGSVGElement>('#svgcontent');
  const root = canvas?.ownerSVGElement;

  if (!root || !canvas) return;

  const toScene = (point: DOMPoint) => point.matrixTransform(canvas.getScreenCTM()!.inverse());
  const center = (g: SVGCircleElement) =>
    toScene(new DOMPoint(g.cx.baseVal.value, g.cy.baseVal.value).matrixTransform(g.getScreenCTM()!));
  const start = toScene(new DOMPoint(event.clientX, event.clientY));
  const anchor = center(opposite);
  const edge = center(grip);

  if (Math.hypot(edge.x - anchor.x, edge.y - anchor.y) < 1e-8) return;

  const draft = { element, grip: true, mode: 'shear' } as const;

  event.preventDefault();
  event.stopPropagation();
  beginWarp(draft);
  root.setPointerCapture(event.pointerId);

  let frame = 0;
  let delta: Point = { x: 0, y: 0 };

  const update = (released: boolean) => {
    const matrix = edgeShear(anchor, edge, delta);

    if (released && matrix.every((v, i) => Math.abs(v - identityMatrix[i]) < 1e-9)) cancelWarp();
    else useWarpDraft.setState({ matrix, released });
  };
  const handle = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return;

    const p = toScene(new DOMPoint(e.clientX, e.clientY));

    delta = { x: p.x - start.x, y: p.y - start.y };

    if (e.type === 'pointercancel') {
      cancelWarp();

      return;
    }

    if (e.type === 'pointerup') {
      cleanup();
      update(true);
    } else if (!frame) {
      frame = requestAnimationFrame(() => {
        frame = 0;
        update(false);
      });
    }
  };
  const cleanup = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', handle, true);
    window.removeEventListener('pointerup', handle, true);
    window.removeEventListener('pointercancel', handle, true);

    if (root.hasPointerCapture(event.pointerId)) root.releasePointerCapture(event.pointerId);

    off();
  };
  const off = useWarpDraft.subscribe((state) => {
    if (state.draft !== draft) cleanup();
  });

  window.addEventListener('pointermove', handle, true);
  window.addEventListener('pointerup', handle, true);
  window.addEventListener('pointercancel', handle, true);
}

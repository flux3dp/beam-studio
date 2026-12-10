import { useCallback, useEffect, useRef, useState } from 'react';

export interface CanvasPoint {
  x: number;
  y: number;
}

interface UseCanvasPointPickerReturn {
  isPicking: boolean;
  startPicking: () => void;
  stopPicking: () => void;
}

/** Convert a pointer position to document coordinates (canvas px), or null when it is not over the canvas */
export const clientToCanvasPoint = (clientX: number, clientY: number): CanvasPoint | null => {
  const workarea = document.getElementById('workarea');
  const content = document.getElementById('svgcontent') as null | SVGSVGElement;

  if (!workarea || !content) return null;

  const rect = workarea.getBoundingClientRect();

  if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;

  const ctm = content.getScreenCTM();

  if (!ctm) return null;

  const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());

  return { x: point.x, y: point.y };
};

/**
 * Let a dialog pick one point on the canvas while it stays open. While picking, the next primary click on
 * the canvas (outside any dialog) is taken by this hook, converted to document coordinates and passed to
 * `onPick`; Esc stops picking and is kept from the dialog and the canvas shortcuts. The canvas mouse
 * handlers are not involved.
 */
const useCanvasPointPicker = (onPick: (point: CanvasPoint) => void): UseCanvasPointPickerReturn => {
  const [isPicking, setIsPicking] = useState(false);
  const onPickRef = useRef(onPick);

  onPickRef.current = onPick;

  const startPicking = useCallback(() => setIsPicking(true), []);
  const stopPicking = useCallback(() => setIsPicking(false), []);

  useEffect(() => {
    if (!isPicking) return undefined;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;

      if ((e.target as Element | null)?.closest?.('.ant-modal-content')) return;

      const point = clientToCanvasPoint(e.clientX, e.clientY);

      if (!point) return;

      e.preventDefault();
      e.stopPropagation();
      onPickRef.current(point);
      setIsPicking(false);
    };

    // the mouse events that follow the pointerdown must not reach the canvas either
    const swallow = (e: MouseEvent) => {
      if (e.button !== 0 || (e.target as Element | null)?.closest?.('.ant-modal-content')) return;

      if (clientToCanvasPoint(e.clientX, e.clientY)) e.stopPropagation();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;

      e.preventDefault();
      e.stopPropagation();
      setIsPicking(false);
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('mousedown', swallow, true);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('mousedown', swallow, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isPicking]);

  return { isPicking, startPicking, stopPicking };
};

export default useCanvasPointPicker;

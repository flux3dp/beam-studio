import { useCallback, useEffect, useRef, useState } from 'react';

import type { DropTarget } from './reorder';
import type { ObjectRow, Row } from './types';

/** Pointer travel before a press on a grip becomes a drag */
const DRAG_THRESHOLD = 4;
/** Band at the list's top and bottom edges that scrolls while dragging */
const EDGE = 32;
/** Fastest edge scroll, px per frame */
const EDGE_SPEED = 12;

export interface DragView {
  /** Where the insertion line sits, in the list's content coordinates; null without a valid drop */
  indicatorTop: null | number;
  /** Past the threshold: a drag, not just a press on the grip */
  isActive: boolean;
  key: string;
  target: DropTarget | null;
}

interface UseRowDragOptions {
  canDrop: (row: ObjectRow, target: DropTarget) => boolean;
  /** Space above the first row inside the scroller (the rows' top inset) */
  inset: number;
  onDrop: (row: ObjectRow, target: DropTarget) => void;
  /** The press became a drag (the row gets selected) */
  onStart: (row: ObjectRow) => void;
  rowHeight: number;
  rows: Row[];
  scrollerRef: React.RefObject<HTMLDivElement | null>;
}

interface Session {
  clientY: number;
  isActive: boolean;
  pointerId: number;
  row: ObjectRow;
  startY: number;
  target: DropTarget | null;
}

/**
 * Drag a row by its grip with the pointer: an insertion line follows, the list scrolls at its edges
 * (targets are worked out from the row sequence, so rows that are not mounted count too), release
 * drops, and Escape or a cancelled pointer drops nothing.
 */
const useRowDrag = ({ canDrop, inset, onDrop, onStart, rowHeight, rows, scrollerRef }: UseRowDragOptions) => {
  const [view, setView] = useState<DragView | null>(null);
  const session = useRef<null | Session>(null);
  const latest = useRef({ canDrop, onDrop, onStart, rowHeight, rows });
  const frame = useRef(0);

  latest.current = { canDrop, onDrop, onStart, rowHeight, rows };

  const locate = useCallback(() => {
    const current = session.current;
    const scroller = scrollerRef.current;

    if (!current?.isActive || !scroller) return;

    const { canDrop: isAllowed, rowHeight: height, rows: sequence } = latest.current;
    const bounds = scroller.getBoundingClientRect();
    const y = current.clientY - bounds.top + scroller.scrollTop - inset;
    const index = Math.max(0, Math.min(sequence.length - 1, Math.floor(y / height)));
    const row = sequence[index];
    let target: DropTarget | null = null;
    let line = 0;

    if (row?.kind === 'layer') {
      target = { anchorKey: null, layerKey: row.key, position: 'top' };
      line = (index + 1) * height;
    } else if (row) {
      const isAbove = y - index * height < height / 2;

      target = { anchorKey: row.key, layerKey: row.layer.key, position: isAbove ? 'above' : 'below' };
      line = (isAbove ? index : index + 1) * height;
    }

    const isValid = Boolean(target) && isAllowed(current.row, target!);

    current.target = isValid ? target : null;
    setView({ indicatorTop: isValid ? line : null, isActive: true, key: current.row.key, target: current.target });
  }, [inset, scrollerRef]);

  const stop = useCallback((shouldDrop: boolean) => {
    const current = session.current;

    session.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    setView(null);

    if (shouldDrop && current?.isActive && current.target) latest.current.onDrop(current.row, current.target);
  }, []);

  // edge scrolling: while the pointer rests near an edge, keep scrolling and re-aiming
  const tick = useCallback(() => {
    const current = session.current;
    const scroller = scrollerRef.current;

    frame.current = 0;

    if (!current?.isActive || !scroller) return;

    const bounds = scroller.getBoundingClientRect();
    const fromTop = current.clientY - bounds.top;
    const fromBottom = bounds.bottom - current.clientY;
    let delta = 0;

    if (fromTop < EDGE) delta = -Math.ceil(((EDGE - Math.max(fromTop, 0)) / EDGE) * EDGE_SPEED);
    else if (fromBottom < EDGE) delta = Math.ceil(((EDGE - Math.max(fromBottom, 0)) / EDGE) * EDGE_SPEED);

    if (delta === 0) return;

    const before = scroller.scrollTop;

    scroller.scrollTop = before + delta;

    if (scroller.scrollTop !== before) {
      locate();
      frame.current = requestAnimationFrame(tick);
    }
  }, [locate, scrollerRef]);

  const isPressed = view !== null;

  useEffect(() => {
    if (!isPressed) return undefined;

    const onMove = (event: PointerEvent) => {
      const current = session.current;

      if (!current || event.pointerId !== current.pointerId) return;

      current.clientY = event.clientY;

      if (!current.isActive) {
        if (Math.abs(event.clientY - current.startY) < DRAG_THRESHOLD) return;

        current.isActive = true;
        latest.current.onStart(current.row);
      }

      locate();

      if (!frame.current) frame.current = requestAnimationFrame(tick);
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId === session.current?.pointerId) stop(true);
    };
    const onCancel = () => stop(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;

      // the drag is the innermost thing to cancel: neither the panel nor the canvas sees this Escape
      event.preventDefault();
      event.stopPropagation();
      stop(false);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [isPressed, locate, stop, tick]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const startDrag = useCallback((row: ObjectRow, event: React.PointerEvent) => {
    if (event.button !== 0 || session.current) return;

    // no text selection, no row click, no canvas gesture
    event.preventDefault();
    event.stopPropagation();
    session.current = {
      clientY: event.clientY,
      isActive: false,
      pointerId: event.pointerId,
      row,
      startY: event.clientY,
      target: null,
    };
    setView({ indicatorTop: null, isActive: false, key: row.key, target: null });
  }, []);

  return { dragView: view, startDrag };
};

export default useRowDrag;

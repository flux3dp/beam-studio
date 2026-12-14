import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { MinusOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import useI18n from '@core/helpers/useI18n';

import { initialView, type Model, renderModel, type View } from './model';
import styles from './StampPreview.module.scss';

const limit = (angle: number) => Math.min(1.24, Math.max(-1.24, angle));
const arrows: Record<string, [number, number]> = {
  ArrowDown: [0, 0.12],
  ArrowLeft: [-0.12, 0],
  ArrowRight: [0.12, 0],
  ArrowUp: [0, -0.12],
};

interface DieProps {
  createModel: () => Model | null;
  inspect?: boolean;
}

const boundOffset = (offset: number, zoom: number) => Math.max((1 - zoom) / 2, Math.min((zoom - 1) / 2, offset));

export default function Die({ createModel, inspect = false }: DieProps) {
  const {
    beambox,
    boxgen,
    global,
    support: { stamp },
  } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<null | { id: number; pan: boolean; x: number; y: number }>(null);
  const [magnification, setMagnification] = useState(1);
  const hint = inspect ? (beambox.preview_modes?.guidance ?? stamp.drag) : stamp.drag;
  const view = useRef<View>(initialView);
  const redraw = useRef<() => void>(null);

  useLayoutEffect(() => {
    const model = createModel();

    if (!model) return;

    const canvas = canvasRef.current!;
    let frame: number | undefined;
    let settle: number | undefined;

    const draw = () => {
      frame = undefined;

      const { clientHeight, clientWidth } = canvas;

      if (!clientWidth || !clientHeight) return;

      const maxEdge = settle === undefined ? 1440 : 640;
      const density = Math.min(window.devicePixelRatio, 2, maxEdge / Math.max(clientWidth, clientHeight));
      const width = Math.max(1, Math.round(clientWidth * density));
      const height = Math.max(1, Math.round(clientHeight * density));

      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      renderModel(canvas, model, view.current);
    };

    const schedule = () => {
      frame ??= requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(schedule);

    observer.observe(canvas);
    redraw.current = () => {
      if (inspect) {
        window.clearTimeout(settle);
        settle = window.setTimeout(() => {
          settle = undefined;
          schedule();
        }, 120);
      }

      schedule();
    };
    schedule();

    return () => {
      observer.disconnect();
      window.clearTimeout(settle);

      if (frame !== undefined) cancelAnimationFrame(frame);

      model.surface.width = 0;
      redraw.current = null;
    };
  }, [createModel, inspect]);

  const zoomBy = useCallback((factor: number, x = 0, y = 0) => {
    const { panX = 0, panY = 0, zoom = 1 } = view.current;
    const next = Math.min(8, Math.max(1, zoom * factor));

    if (next === zoom) return;

    // Anchor the point under the cursor while changing magnification.
    view.current = {
      ...view.current,
      panX: boundOffset(x + ((panX - x) * next) / zoom, next),
      panY: boundOffset(y + ((panY - y) * next) / zoom, next),
      zoom: next,
    };
    setMagnification(next);
    redraw.current?.();
  }, []);

  useLayoutEffect(() => {
    if (!inspect) return;

    const canvas = canvasRef.current!;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();

      const { height, left, top, width } = canvas.getBoundingClientRect();

      if (!width || !height) return;

      const distance = event.deltaY * (event.deltaMode ? 16 : 1);

      zoomBy(Math.exp(-distance / 420), (event.clientX - left) / width - 0.5, (event.clientY - top) / height - 0.5);
    };

    canvas.addEventListener('wheel', wheel, { passive: false });

    return () => canvas.removeEventListener('wheel', wheel);
  }, [inspect, zoomBy]);

  const rotate = (dx: number, dy: number) => {
    view.current = { ...view.current, pitch: limit(view.current.pitch - dy), yaw: limit(view.current.yaw + dx) };
    redraw.current?.();
  };
  const reset = () => {
    view.current = initialView;
    setMagnification(1);
    redraw.current?.();
  };

  return (
    <>
      <div className={styles.stage}>
        <canvas
          aria-label={hint}
          className={styles.die}
          onContextMenu={inspect ? (event) => event.preventDefault() : undefined}
          onDoubleClick={reset}
          onKeyDown={(event) => {
            const delta = arrows[event.key];

            const factor = inspect && ({ '+': 1.4, '-': 1 / 1.4, '=': 1.4 } as Record<string, number>)[event.key];

            if (!delta && !factor && event.key !== 'Home') return;

            event.preventDefault();
            event.stopPropagation();

            if (delta) rotate(...delta);
            else if (factor) zoomBy(factor);
            else reset();
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onPointerDown={(event) => {
            const pan = inspect && (event.button === 2 || event.shiftKey);

            if ((!pan && event.button !== 0) || drag.current) return;

            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: event.pointerId, pan, x: event.clientX, y: event.clientY };
          }}
          onPointerMove={(event) => {
            const last = drag.current;

            if (!last || last.id !== event.pointerId) return;

            const dx = event.clientX - last.x;
            const dy = event.clientY - last.y;

            if (last.pan) {
              const { panX = 0, panY = 0, zoom = 1 } = view.current;

              view.current = {
                ...view.current,
                panX: boundOffset(panX + dx / event.currentTarget.clientWidth, zoom),
                panY: boundOffset(panY + dy / event.currentTarget.clientHeight, zoom),
              };
              redraw.current?.();
            } else {
              rotate(dx / 160, dy / 160);
            }

            last.x = event.clientX;
            last.y = event.clientY;
          }}
          ref={canvasRef}
          tabIndex={0}
          title={inspect ? boxgen.control_tooltip : undefined}
        />
      </div>
      <div className={styles.hint}>
        {hint}
        {inspect && (
          <>
            <Button
              aria-label={global.editing.zoom_out}
              disabled={magnification <= 1}
              icon={<MinusOutlined />}
              onClick={() => zoomBy(1 / 1.4)}
              size="small"
              title={global.editing.zoom_out}
              type="text"
            />
            <span className={styles.zoom}>{Math.round(magnification * 100)}%</span>
            <Button
              aria-label={global.editing.zoom_in}
              disabled={magnification >= 8}
              icon={<PlusOutlined />}
              onClick={() => zoomBy(1.4)}
              size="small"
              title={global.editing.zoom_in}
              type="text"
            />
          </>
        )}
        <Button
          aria-label={global.editing.reset_view}
          icon={<ReloadOutlined />}
          onClick={reset}
          size="small"
          title={global.editing.reset_view}
          type="text"
        />
      </div>
    </>
  );
}

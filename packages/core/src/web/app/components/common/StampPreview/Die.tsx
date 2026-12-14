import React, { useLayoutEffect, useRef } from 'react';

import { ReloadOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import useI18n from '@core/helpers/useI18n';

import { initialView, type Model, renderModel } from './model';
import styles from './StampPreview.module.scss';

const limit = (angle: number) => Math.min(1.24, Math.max(-1.24, angle));
const arrows: Record<string, [number, number]> = {
  ArrowDown: [0, 0.12],
  ArrowLeft: [-0.12, 0],
  ArrowRight: [0.12, 0],
  ArrowUp: [0, -0.12],
};

export default function Die({ createModel }: { createModel: () => Model | null }) {
  const {
    global,
    support: { stamp },
  } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<null | { id: number; x: number; y: number }>(null);
  const view = useRef(initialView);
  const redraw = useRef<() => void>(null);

  useLayoutEffect(() => {
    const model = createModel();

    if (!model) return;

    const canvas = canvasRef.current!;
    let frame: number | undefined;

    const draw = () => {
      frame = undefined;

      const { clientHeight, clientWidth } = canvas;

      if (!clientWidth || !clientHeight) return;

      const density = Math.min(window.devicePixelRatio, 2, 1440 / Math.max(clientWidth, clientHeight));
      const width = Math.round(clientWidth * density);
      const height = Math.round(clientHeight * density);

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
    redraw.current = schedule;
    schedule();

    return () => {
      observer.disconnect();

      if (frame !== undefined) cancelAnimationFrame(frame);

      model.surface.width = 0;
      redraw.current = null;
    };
  }, [createModel]);

  const rotate = (dx: number, dy: number) => {
    view.current = { pitch: limit(view.current.pitch - dy), yaw: limit(view.current.yaw + dx) };
    redraw.current?.();
  };
  const reset = () => {
    view.current = initialView;
    redraw.current?.();
  };

  return (
    <>
      <div className={styles.stage}>
        <canvas
          aria-label={stamp.drag}
          className={styles.die}
          onDoubleClick={reset}
          onKeyDown={(event) => {
            const delta = arrows[event.key];

            if (!delta && event.key !== 'Home') return;

            event.preventDefault();
            event.stopPropagation();

            if (delta) rotate(...delta);
            else reset();
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onPointerDown={(event) => {
            if (event.button !== 0 || drag.current) return;

            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          }}
          onPointerMove={(event) => {
            const last = drag.current;

            if (!last || last.id !== event.pointerId) return;

            rotate((event.clientX - last.x) / 160, (event.clientY - last.y) / 160);
            last.x = event.clientX;
            last.y = event.clientY;
          }}
          ref={canvasRef}
          tabIndex={0}
        />
      </div>
      <div className={styles.hint}>
        {stamp.drag}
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

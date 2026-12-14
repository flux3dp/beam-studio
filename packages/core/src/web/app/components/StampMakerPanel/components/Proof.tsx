import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { MinusOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import previewStyles from '@core/app/components/common/StampPreview/StampPreview.module.scss';
import useI18n from '@core/helpers/useI18n';

import { type BitmapStamp, paintProof } from './bitmap';
import styles from './Proof.module.scss';

const initial = { x: 0, y: 0, zoom: 1 };
const step = Math.SQRT2;
const maximum = 64;
const clamp = (offset: number, size: number, viewport: number) => {
  const limit = Math.max(0, (size - viewport) / 2);

  return Math.max(-limit, Math.min(limit, offset));
};

export default function Proof({ bitmap }: { bitmap: BitmapStamp }) {
  const {
    global: { editing },
    support: { stamp_ui },
  } = useI18n();
  const paper = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<null | { id: number; x: number; y: number }>(null);
  const [size, setSize] = useState({ height: 0, width: 0 });
  const [view, setView] = useState(initial);
  const { mm, pixels } = bitmap;
  const scale = 0.92 * Math.min(size.width / mm.width, size.height / mm.height);
  const fitWidth = mm.width * scale;
  const fitHeight = mm.height * scale;
  const width = fitWidth * view.zoom;
  const height = fitHeight * view.zoom;
  const x = clamp(view.x, width, size.width);
  const y = clamp(view.y, height, size.height);

  useLayoutEffect(() => {
    const target = canvas.current!;

    paintProof(target, bitmap);

    return () => {
      target.width = 0;
    };
  }, [bitmap]);

  useLayoutEffect(() => {
    const target = paper.current!;
    const resize = () => setSize({ height: target.clientHeight, width: target.clientWidth });
    const observer = new ResizeObserver(resize);

    resize();
    observer.observe(target);

    return () => observer.disconnect();
  }, []);

  const move = (dx: number, dy: number) => {
    setView((current) => ({
      x: clamp(current.x + dx, width, size.width),
      y: clamp(current.y + dy, height, size.height),
      zoom: current.zoom,
    }));
  };

  const zoomBy = useCallback(
    (factor: number, anchorX = 0, anchorY = 0) => {
      setView((current) => {
        const zoom = Math.min(maximum, Math.max(1, current.zoom * factor));
        const ratio = zoom / current.zoom;
        const left = clamp(current.x, fitWidth * current.zoom, size.width);
        const top = clamp(current.y, fitHeight * current.zoom, size.height);

        return {
          x: clamp(anchorX + (left - anchorX) * ratio, fitWidth * zoom, size.width),
          y: clamp(anchorY + (top - anchorY) * ratio, fitHeight * zoom, size.height),
          zoom,
        };
      });
    },
    [fitWidth, fitHeight, size],
  );

  useLayoutEffect(() => {
    const target = paper.current!;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();

      const rect = target.getBoundingClientRect();
      const distance = event.deltaY * (event.deltaMode ? 16 : 1);

      zoomBy(
        Math.exp(-distance / 420),
        event.clientX - rect.left - rect.width / 2,
        event.clientY - rect.top - rect.height / 2,
      );
    };

    target.addEventListener('wheel', wheel, { passive: false });

    return () => target.removeEventListener('wheel', wheel);
  }, [zoomBy]);

  const reset = () => setView(initial);

  return (
    <>
      <div
        aria-label={stamp_ui.proof}
        className={styles.paper}
        onDoubleClick={reset}
        onKeyDown={(event) => {
          const actions: Record<string, () => void> = {
            '+': () => zoomBy(step),
            '-': () => zoomBy(1 / step),
            '=': () => zoomBy(step),
            ArrowDown: () => move(0, -40),
            ArrowLeft: () => move(40, 0),
            ArrowRight: () => move(-40, 0),
            ArrowUp: () => move(0, 40),
            Home: reset,
          };

          if (!Object.hasOwn(actions, event.key)) return;

          event.preventDefault();
          event.stopPropagation();
          actions[event.key]();
        }}
        onLostPointerCapture={() => {
          pointer.current = null;
        }}
        onPointerDown={(event) => {
          if (pointer.current || event.button !== 0) return;

          event.currentTarget.setPointerCapture(event.pointerId);
          pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          const last = pointer.current;

          if (!last || last.id !== event.pointerId) return;

          move(event.clientX - last.x, event.clientY - last.y);
          last.x = event.clientX;
          last.y = event.clientY;
        }}
        ref={paper}
        role="img"
        tabIndex={0}
      >
        <canvas
          ref={canvas}
          style={{
            height,
            imageRendering: width >= pixels.width && height >= pixels.height ? 'pixelated' : 'auto',
            left: (size.width - width) / 2 + x,
            top: (size.height - height) / 2 + y,
            width,
          }}
        />
      </div>
      <div className={previewStyles.hint}>
        <Button
          aria-label={editing.zoom_out}
          disabled={view.zoom <= 1}
          icon={<MinusOutlined />}
          onClick={() => zoomBy(1 / step)}
          size="small"
          title={editing.zoom_out}
          type="text"
        />
        <span className={previewStyles.zoom}>{Math.round(view.zoom * 100)}%</span>
        <Button
          aria-label={editing.zoom_in}
          disabled={view.zoom >= maximum}
          icon={<PlusOutlined />}
          onClick={() => zoomBy(step)}
          size="small"
          title={editing.zoom_in}
          type="text"
        />
        <Button
          aria-label={editing.reset_view}
          icon={<ReloadOutlined />}
          onClick={reset}
          size="small"
          title={editing.reset_view}
          type="text"
        />
      </div>
    </>
  );
}

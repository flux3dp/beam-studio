import React, { useEffect, useRef, useState } from 'react';

import { ExpandOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Space } from 'antd';

import useI18n from '@core/helpers/useI18n';

import styles from './VectorInspector.module.scss';

interface VectorInspectorProps {
  bounds: { height: number; width: number; x: number; y: number };
  children: React.ReactNode;
  className: string;
  controls: React.ReactNode;
  label: string;
  testId?: string;
}

const initial = { scale: 1, x: 0, y: 0 };
const maxZoom = 64;

// Store the centre relative to the fitted bounds. Changing strength or view keeps
// the area under inspection, even when the two outlines have different extents.
const limit = (offset: number, scale: number) => {
  const edge = (1 - 1 / scale) / 2;

  return Math.min(edge, Math.max(-edge, offset));
};

function zoom(view: typeof initial, factor: number, x = 0, y = 0) {
  const scale = Math.max(1, Math.min(maxZoom, view.scale * factor));
  const shift = 1 / view.scale - 1 / scale;

  return { scale, x: limit(view.x + x * shift, scale), y: limit(view.y + y * shift, scale) };
}

/** All outlines share a viewBox. Changing the visible versions never refits the drawing. */
const VectorInspector = ({ bounds, children, className, controls, label, testId }: VectorInspectorProps) => {
  const { editing } = useI18n().global;
  const [view, setView] = useState(initial);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<null | { fit: number; id: number; x: number; y: number }>(null);
  const { height, width, x, y } = bounds;
  const { scale } = view;
  const left = x + width * (0.5 + view.x - 0.5 / scale);
  const top = y + height * (0.5 + view.y - 0.5 / scale);

  useEffect(() => {
    const node = svg.current!;

    const wheel = (event: WheelEvent) => {
      event.preventDefault();

      const rect = node.getBoundingClientRect();
      const fit = Math.min(rect.width / width, rect.height / height);

      if (!fit) return;

      const dx = (event.clientX - rect.left - rect.width / 2) / fit / width;
      const dy = (event.clientY - rect.top - rect.height / 2) / fit / height;

      setView((prior) => zoom(prior, 2 ** (-Math.sign(event.deltaY) / 3), dx, dy));
    };

    node.addEventListener('wheel', wheel, { passive: false });

    return () => node.removeEventListener('wheel', wheel);
  }, [width, height]);

  return (
    <>
      <div className={styles.row}>
        {controls}
        <Space size={4}>
          <Button
            aria-label={editing.zoom_out}
            data-testid="compare-zoom-out"
            disabled={scale <= 1}
            icon={<MinusOutlined />}
            onClick={() => setView(zoom(view, 0.5))}
            title={editing.zoom_out}
            type="text"
          />
          <span className={styles.zoom}>{Math.round(scale * 100)}%</span>
          <Button
            aria-label={editing.zoom_in}
            data-testid="compare-zoom-in"
            disabled={scale >= maxZoom}
            icon={<PlusOutlined />}
            onClick={() => setView(zoom(view, 2))}
            title={editing.zoom_in}
            type="text"
          />
          <Button
            aria-label={editing.reset_view}
            data-testid="compare-reset"
            icon={<ExpandOutlined />}
            onClick={() => setView(initial)}
            title={editing.reset_view}
            type="text"
          />
        </Space>
      </div>
      <svg
        aria-label={label}
        className={className}
        data-testid={testId}
        fill="none"
        onKeyDown={(event) => {
          const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
          const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');

          if (!dx && !dy) return;

          event.preventDefault();
          setView({ scale, x: limit(view.x + dx / (5 * scale), scale), y: limit(view.y + dy / (5 * scale), scale) });
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onPointerDown={(event) => {
          if (event.button !== 0 || scale === 1) return;

          const rect = event.currentTarget.getBoundingClientRect();
          const fit = Math.min(rect.width / width, rect.height / height);

          if (!fit) return;

          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { fit, id: event.pointerId, x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          const start = drag.current;

          if (start?.id !== event.pointerId) return;

          // Wheel zoom can move the centre mid-drag. Apply only the latest pointer delta.
          const dx = (event.clientX - start.x) / start.fit / width;
          const dy = (event.clientY - start.y) / start.fit / height;

          start.x = event.clientX;
          start.y = event.clientY;
          setView((prior) => ({
            scale: prior.scale,
            x: limit(prior.x - dx / prior.scale, prior.scale),
            y: limit(prior.y - dy / prior.scale, prior.scale),
          }));
        }}
        ref={svg}
        role="img"
        style={{ cursor: scale > 1 ? 'grab' : 'default' }}
        tabIndex={0}
        viewBox={`${left} ${top} ${width / scale} ${height / scale}`}
      >
        {children}
      </svg>
    </>
  );
};

export default VectorInspector;

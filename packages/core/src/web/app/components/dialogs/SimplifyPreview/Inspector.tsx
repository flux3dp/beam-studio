import React, { useEffect, useRef, useState } from 'react';

import { ExpandOutlined, MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Radio, Space } from 'antd';

import useI18n from '@core/helpers/useI18n';

import type { Preview } from './geometry';
import type { Session } from './session';
import styles from './SimplifyPreview.module.scss';

interface InspectorProps {
  preview: Preview;
  session: Session;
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

const Inspector = ({ preview, session }: InspectorProps) => {
  const {
    global: { editing },
    simplify_preview: t,
  } = useI18n();
  const [mode, setMode] = useState<'original' | 'overlay' | 'result'>('overlay');
  const [view, setView] = useState(initial);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<null | { id: number; view: typeof initial; x: number; y: number }>(null);
  const { height, width, x, y } = preview.box;
  const { scale } = view;
  const left = x + width * (0.5 + view.x - 0.5 / scale);
  const top = y + height * (0.5 + view.y - 0.5 / scale);

  useEffect(() => {
    const node = svg.current!;

    const wheel = (event: WheelEvent) => {
      event.preventDefault();

      const rect = node.getBoundingClientRect();
      const fit = Math.min(rect.width / width, rect.height / height);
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
        <Radio.Group aria-label={t.title} onChange={(event) => setMode(event.target.value)} value={mode}>
          <Radio.Button value="original">
            <span aria-hidden className={styles.original} />
            {t.original}
          </Radio.Button>
          <Radio.Button value="overlay">{t.overlay}</Radio.Button>
          <Radio.Button value="result">
            <span aria-hidden className={styles.result} />
            {t.result}
          </Radio.Button>
        </Radio.Group>
        <Space size={4}>
          <Button
            aria-label={editing.zoom_out}
            disabled={scale <= 1}
            icon={<MinusOutlined />}
            onClick={() => setView(zoom(view, 0.5))}
            title={editing.zoom_out}
            type="text"
          />
          <span className={styles.zoom}>{Math.round(scale * 100)}%</span>
          <Button
            aria-label={editing.zoom_in}
            disabled={scale >= maxZoom}
            icon={<PlusOutlined />}
            onClick={() => setView(zoom(view, 2))}
            title={editing.zoom_in}
            type="text"
          />
          <Button
            aria-label={editing.reset_view}
            icon={<ExpandOutlined />}
            onClick={() => setView(initial)}
            title={editing.reset_view}
            type="text"
          />
        </Space>
      </div>
      <svg
        aria-label={`${t[mode]}. ${t.inspect}`}
        className={styles.canvas}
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

          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, view, x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          const start = drag.current;

          if (start?.id !== event.pointerId) return;

          const rect = event.currentTarget.getBoundingClientRect();
          const fit = Math.min(rect.width / width, rect.height / height) * scale;

          setView({
            scale,
            x: limit(start.view.x - (event.clientX - start.x) / fit / width, scale),
            y: limit(start.view.y - (event.clientY - start.y) / fit / height, scale),
          });
        }}
        ref={svg}
        role="img"
        style={{ cursor: scale > 1 ? 'grab' : 'default' }}
        tabIndex={0}
        viewBox={`${left} ${top} ${width / scale} ${height / scale}`}
      >
        <g transform={`matrix(${session.matrix.join(' ')})`}>
          {mode !== 'original' && (
            <path className={styles.result} d={preview.d} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          )}
          {mode !== 'result' && (
            <path
              className={styles.original}
              d={session.source}
              strokeDasharray="6 4"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </g>
      </svg>
      <div className={styles.hint}>{t.inspect}</div>
    </>
  );
};

export default Inspector;

import React from 'react';

import { useStorageStore } from '@core/app/stores/storageStore';
import useI18n from '@core/helpers/useI18n';

import { project, readDistance, samePoint } from './geometry';
import type { PickedPoint } from './geometry';
import styles from './MeasurePoints.module.scss';
import { stopMeasurePoints } from './openState';

interface OverlayProps {
  a?: PickedPoint;
  b?: PickedPoint;
  bounds: DOMRect;
  error?: 'ambiguous' | 'different' | 'unavailable';
  hover?: PickedPoint;
  matrix: DOMMatrix | null;
  onRestart: () => void;
}

export default function Overlay({ a, b, bounds, error, hover, matrix, onRestart }: OverlayProps) {
  const lang = useI18n().measure_points;
  const inch = useStorageStore((state) => state.isInch);
  const first = a ?? hover;
  const second = b ?? (a && hover && !samePoint(a, hover) ? hover : undefined);
  const relative = (point: PickedPoint) => {
    if (!matrix) return undefined;

    const { x, y } = project(matrix, point);

    return { x: x - bounds.left, y: y - bounds.top };
  };
  const from = first && relative(first);
  const to = second && relative(second);
  const value = matrix && a && second && readDistance(a, second, inch);
  const midpoint = from && to && { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const prompt = error ? lang[error] : b ? lang.distance : a ? lang.end : lang.start;
  const source = (point: PickedPoint) => (point.snapped ? lang.snapped : lang.free);

  return (
    <>
      <svg aria-hidden className={styles.drawing} height="100%" width="100%">
        {from && to && <line strokeDasharray={b ? undefined : '6 4'} x1={from.x} x2={to.x} y1={from.y} y2={to.y} />}
        {[first, second].map((point, index) => {
          const pos = index ? to : from;
          const label = index ? 'B' : 'A';

          if (!point || !pos) return null;

          return (
            <g key={label} transform={`translate(${pos.x} ${pos.y})`}>
              <circle r="6" />
              {point.snapped && <circle className={styles.dot} r="3" />}
              <text x={pos.x + 24 < bounds.width ? 10 : -20} y={pos.y < 24 ? 20 : -8}>
                {label}
              </text>
            </g>
          );
        })}
      </svg>
      {midpoint && value && midpoint.x > 60 && midpoint.x < bounds.width - 60 && midpoint.y > 40 && (
        <span aria-hidden className={styles.length} style={{ left: midpoint.x, top: midpoint.y }}>
          {value.distance}
        </span>
      )}
      <section aria-label={lang.menu} className={styles.panel}>
        <div aria-atomic aria-live={hover && !b && !error ? 'off' : 'polite'}>
          <div className={styles.prompt}>{prompt}</div>
          {value && (
            <>
              <strong>{value.distance}</strong>
              <div className={styles.axes}>
                <span>ΔX {value.x}</span>
                <span>ΔY {value.y}</span>
              </div>
            </>
          )}
          {matrix && first && (
            <div className={styles.sources}>
              <span>A · {source(first)}</span>
              {second && <span>B · {source(second)}</span>}
            </div>
          )}
        </div>
        <div className={styles.actions}>
          <button onClick={stopMeasurePoints} type="button">
            {lang.cancel} <kbd>Esc</kbd>
          </button>
          {a && (
            <button onClick={onRestart} type="button">
              {lang.restart}
            </button>
          )}
        </div>
      </section>
    </>
  );
}

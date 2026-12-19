import React from 'react';

import type { Chart, Profile } from '@core/helpers/gradient-calibration/model';

import { messages } from './copy';
import styles from './Gradient.module.scss';

const colors = ['#8592a4', '#176ad6', '#b55619'];
const percent = (value: number) => `${(100 * value).toFixed(1)}%`;

export function Settings({
  active,
  chart,
  onSelect,
}: {
  active: number;
  chart: Chart;
  onSelect?: (index: number) => void;
}) {
  const t = messages();

  return (
    <div className={styles.summary}>
      <strong>{chart.material || t.invalidMaterial}</strong>
      <span className={styles.hint}>
        {t.size} · {chart.size} · {t.columns} · {chart.columns}
      </span>
      {onSelect && chart.settings.length > 1 && <span className={styles.hint}>{t.inspect}</span>}
      {chart.settings.map(({ power, speed }, i) => {
        const content = (
          <>
            <span className={styles.badge}>{i + 1}</span>
            <span>
              {power}% · {speed} mm/s
            </span>
          </>
        );

        return onSelect ? (
          <button aria-pressed={i === active} key={i} onClick={() => onSelect(i)} type="button">
            {content}
          </button>
        ) : (
          <div key={i}>{content}</div>
        );
      })}
    </div>
  );
}

export default function Curves({ active, row }: { active: number; row: Profile['rows'][number] }) {
  const t = messages();
  const labels = [t.measured, t.fitted, t.lookup];
  const points = (values: number[], scale: number) =>
    values.map((v, i) => `${i * 2},${160 - (160 * v) / scale}`).join(' ');

  return (
    <div className={styles.curves}>
      <div aria-live="polite" className={styles.stats}>
        <strong>
          {t.setting} {active + 1}
        </strong>
        <span>
          {t.range}{' '}
          <strong>
            {percent(row.response[0])} – {percent(row.response[255])}
          </strong>
        </span>
        <span>
          {t.levels} <strong>{new Set(row.lut).size} / 256</strong>
        </span>
      </div>
      <svg aria-label={labels.join(', ')} role="img" viewBox="-60 -12 630 204">
        {[0, 0.25, 0.5, 0.75, 1].map((n) => (
          <g key={n}>
            <path d={`M0 ${160 * n}h510 M${510 * n} 0v160`} stroke="#e6e8ec" />
            <text textAnchor="end" x={-8} y={160 * n + 5}>
              {100 - n * 100}%
            </text>
            <text x={518} y={160 * n + 5}>
              {Math.round(255 * (1 - n))}
            </text>
            <text textAnchor="middle" x={510 * n} y={181}>
              {Math.round(n * 255)}
            </text>
          </g>
        ))}
        {[row.raw, row.response, row.lut].map((values, index) => (
          <polyline
            fill="none"
            key={index}
            points={points(values, index === 2 ? 255 : 1)}
            stroke={colors[index]}
            strokeDasharray={index === 2 ? '6 3' : undefined}
            strokeWidth={index === 0 ? 1 : 2}
          />
        ))}
      </svg>
      <div className={styles.legend}>
        {labels.map((label, index) => (
          <span key={label}>
            <i style={{ borderColor: colors[index] }} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

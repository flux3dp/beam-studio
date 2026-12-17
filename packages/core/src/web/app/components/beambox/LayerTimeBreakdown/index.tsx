import React, { memo } from 'react';

import type { LayerTime } from '@core/helpers/fcode/layerTimes';

import { formatPreviewClock } from '../PathPreview/formatPreviewDuration';

import styles from './LayerTimeBreakdown.module.scss';

interface LayerTimeBreakdownProps {
  label: string;
  layers: ReadonlyArray<LayerTime>;
}

const LayerTimeBreakdown = memo(function LayerTimeBreakdown({ label, layers }: LayerTimeBreakdownProps) {
  if (!layers.length) return null;

  // Job setup and return travel can fall outside the timed layers.
  const total = layers.reduce((sum, layer) => sum + layer.seconds, 0);

  return (
    <ul aria-label={label} className={styles.list} tabIndex={0}>
      {layers.map(({ color, name, seconds }, index) => (
        <li className={styles.row} key={index}>
          <span aria-hidden className={styles.swatch} style={{ backgroundColor: color }} />
          <bdi className={styles.name}>{name}</bdi>
          <span className={styles.duration} dir="ltr">
            {seconds > 0 && seconds < 1 ? '<0:01' : formatPreviewClock(seconds)}
          </span>
          <span aria-hidden className={styles.track}>
            <span style={{ width: `${total ? (seconds / total) * 100 : 0}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
});

export function LayerTimeDetails({ label, layers }: LayerTimeBreakdownProps) {
  if (!layers.length) return null;

  return (
    <details className={styles.details}>
      <summary>{label}</summary>
      <LayerTimeBreakdown label={label} layers={layers} />
    </details>
  );
}

export default LayerTimeBreakdown;

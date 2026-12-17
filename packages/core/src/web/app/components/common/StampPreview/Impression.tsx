import React, { useLayoutEffect, useRef } from 'react';

import useI18n from '@core/helpers/useI18n';

import styles from './StampPreview.module.scss';
import { addInkGrain } from './surface';

export default function Impression({ paint }: { paint: (canvas: HTMLCanvasElement) => void }) {
  const { stamp } = useI18n().support;
  const canvas = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const target = canvas.current!;

    paint(target);
    addInkGrain(target);

    return () => {
      target.width = 0;
    };
  }, [paint]);

  return (
    <div className={styles.stage}>
      <div className={styles.paper}>
        <canvas aria-label={stamp.ink} ref={canvas} role="img" />
      </div>
    </div>
  );
}

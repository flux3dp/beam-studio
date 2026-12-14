import React, { useLayoutEffect, useRef } from 'react';

import useI18n from '@core/helpers/useI18n';

import styles from '../Preview.module.scss';

import { addInkGrain, paintSurface } from './surface';
import useStampSurface from './useStampSurface';

export default function Impression() {
  const { flipHorizontal, shape, sizeRatio } = useStampSurface();
  const { stamp } = useI18n().support;
  const canvas = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    if (!shape) return;

    const target = canvas.current!;

    paintSurface(target, { flipHorizontal, shape, sizeRatio }, 'paper');
    addInkGrain(target);

    return () => {
      target.width = 0;
    };
  }, [flipHorizontal, shape, sizeRatio]);

  return (
    <div className={styles.stage}>
      <div className={styles.paper}>
        <canvas aria-label={stamp.ink} ref={canvas} role="img" />
      </div>
    </div>
  );
}

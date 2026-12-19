import React, { useEffect, useRef } from 'react';

import { ExpandOutlined } from '@ant-design/icons';

import useI18n from '@core/helpers/useI18n';

import useStampStore from '../useStampStore';

import styles from './OptionsPanel.module.scss';
import { paintSurface } from './stampPreview/surface';
import useStampSurface from './stampPreview/useStampSurface';

export function ImpressionCanvas({ thumbnail = false }: { thumbnail?: boolean }) {
  const { stamp } = useI18n().support;
  const canvas = useRef<HTMLCanvasElement>(null);
  const pending = useStampStore((s) => s.pendingTemplateId !== null);
  const { flipHorizontal, shape, sizeRatio } = useStampSurface();

  useEffect(() => {
    if (!pending && shape && canvas.current) {
      paintSurface(canvas.current, { flipHorizontal, shape, sizeRatio }, 'paper', 256);
    }
  }, [flipHorizontal, pending, shape, sizeRatio]);

  if (!shape || pending) return null;

  return thumbnail ? <canvas aria-hidden ref={canvas} /> : <canvas aria-label={stamp.ink} ref={canvas} role="img" />;
}

export default function PaperProof({ onEnlarge }: { onEnlarge: () => void }) {
  const { stamp } = useI18n().support;

  return (
    <button aria-label={stamp.imprint} className={styles.proof} onClick={onEnlarge} type="button">
      <span>
        {stamp.ink}
        <ExpandOutlined aria-hidden />
      </span>
      <ImpressionCanvas />
    </button>
  );
}

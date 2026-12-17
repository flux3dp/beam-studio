import React, { useState } from 'react';

import { Radio } from 'antd';

import VectorInspector from '@core/app/widgets/VectorInspector';
import useI18n from '@core/helpers/useI18n';

import type { Preview } from './geometry';
import type { Session } from './session';
import styles from './SimplifyPreview.module.scss';

interface InspectorProps {
  preview: Preview;
  session: Session;
}

const Inspector = ({ preview, session }: InspectorProps) => {
  const t = useI18n().simplify_preview;
  const [mode, setMode] = useState<'original' | 'overlay' | 'result'>('overlay');
  const controls = (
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
  );

  return (
    <>
      <VectorInspector
        bounds={preview.box}
        className={styles.canvas}
        controls={controls}
        label={`${t[mode]}. ${t.inspect}`}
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
      </VectorInspector>
      <div className={styles.hint}>{t.inspect}</div>
    </>
  );
};

export default Inspector;

import React, { useCallback, useImperativeHandle, useRef, useState } from 'react';

import { UndoOutlined } from '@ant-design/icons';

import ConfigSlider from '@core/app/components/beambox/RightPanel/ConfigPanel/ConfigSlider';
import useI18n from '@core/helpers/useI18n';

import styles from './ObjectPreview.module.scss';

export interface RotationHandle {
  angle: number;
  reset: () => void;
  sync: (degrees: number) => void;
}

interface RotationSliderProps {
  onManual: () => void;
  onRotate: (degrees: number) => void;
  ref: React.Ref<RotationHandle>;
}

// Only this control needs to re-render as the spindle turns.
export default function RotationSlider({ onManual, onRotate, ref }: RotationSliderProps) {
  const { rotary_object: t } = useI18n();
  const [angle, setAngle] = useState(0);
  const [draft, setDraft] = useState<null | number>(null);
  const pending = useRef(false);
  const change = (degrees: number) => {
    onManual();
    setAngle(degrees);
    onRotate(degrees);
  };
  const preview = useCallback(
    (next: null | number) => {
      if (next === null && !pending.current) return;

      pending.current = next !== null;
      setDraft(next);
      onRotate(next ?? angle);
    },
    [angle, onRotate],
  );
  const text = (draft ?? angle) + '°';

  useImperativeHandle(ref, () => ({ angle, reset: () => change(0), sync: setAngle }));

  return (
    <div className={styles.slider} onKeyDownCapture={onManual} onPointerDownCapture={onManual}>
      <span className={styles.offsetLabel}>{t.rotation}</span>
      <output>{text}</output>
      <button
        aria-label={t.rotation + ' · 0°'}
        id="preview-rotary-zero"
        onClick={() => change(0)}
        title={t.rotation + ' · 0°'}
        type="button"
      >
        <UndoOutlined />
      </button>
      <div className={styles.rail}>
        <ConfigSlider
          ariaLabel={t.rotation}
          ariaValueText={text}
          id="preview-rotary-rotation"
          max={360}
          min={0}
          onChange={change}
          onPreview={preview}
          step={1}
          value={angle}
        />
      </div>
    </div>
  );
}

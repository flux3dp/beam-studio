import type { ReactNode } from 'react';
import React, { useCallback } from 'react';

import { Slider } from 'antd';

import { setCameraPreviewState, useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import useI18n from '@core/helpers/useI18n';

import styles from './OpacitySlider.module.scss';

const formatPercent = (val: number): string => `${val * 100}%`;

const OpacitySlider = (): ReactNode => {
  const lang = useI18n().canvas_control;
  const opacity = useCameraPreviewStore((state) => state.bgOpacity);

  const updateBgOpacity = useCallback((val: number) => {
    const container: null | SVGGElement = document.querySelector('#previewSvg');

    if (container) container.style.opacity = String(val);
  }, []);

  const handleChange = (val: number) => {
    setCameraPreviewState({ bgOpacity: val });
    updateBgOpacity(val);
  };

  return (
    <>
      <Slider
        // antd's types leave out rc-slider's handle labels, which antd forwards to the handle
        {...({ ariaLabelForHandle: lang.opacity, ariaValueTextFormatterForHandle: formatPercent } as object)}
        className={styles.slider}
        max={1}
        min={0}
        onChange={handleChange}
        step={0.25}
        tooltip={{ open: false }}
        value={opacity}
      />
      <div className={styles.value}>{formatPercent(opacity)}</div>
    </>
  );
};

export default OpacitySlider;

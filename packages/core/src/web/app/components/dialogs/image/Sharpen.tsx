import React, { useEffect, useId, useRef, useState } from 'react';

import { InputNumber, Slider } from 'antd';

import getOpenCV from '@core/helpers/api/open-cv';
import { blobToDataUrl } from '@core/helpers/image/originalColors';
import { trySharpen } from '@core/helpers/swiftray-editor/client';
import useI18n from '@core/helpers/useI18n';

import ImageEditComparePanel from './ImageEditComparePanel';
import styles from './index.module.scss';
import { useImageFilter } from './useImageFilter';

interface Props {
  element: SVGImageElement;
  onClose: () => void;
  src: string;
}

export const Sharpen = ({ element, onClose, src }: Props) => {
  const t = useI18n().beambox.photo_edit_panel;
  const [sharpness, setSharpness] = useState(0);
  const [sharpRadius, setSharpRadius] = useState(1);
  const { applyFilter, close, compareBase64, displayBase64, displayOptions, setState, state } = useImageFilter(
    element,
    src,
    onClose,
    'Sharpen Image',
  );
  const hintId = useId();
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), [element, src]);

  const cancel = () => {
    pending.current?.abort();
    close();
  };

  const handleSharp = (isPreview: boolean) => {
    const { imageWidth, origWidth } = state;
    const radius = isPreview ? Math.ceil(sharpRadius * (imageWidth / origWidth)) : Math.round(sharpRadius);
    const sharpen = async (url: string) => {
      pending.current?.abort();

      const controller = new AbortController();

      pending.current = controller;

      const local = await trySharpen(url, sharpness, radius, controller.signal, isPreview ? undefined : displayOptions);

      if (controller.signal.aborted) return null;

      if (local && 'original' in local) {
        const display = await blobToDataUrl(local.display);

        if (controller.signal.aborted) return null;

        return { display, original: URL.createObjectURL(local.original) };
      }

      return URL.createObjectURL(local ?? (await getOpenCV().sharpen(url, sharpness, radius)));
    };

    return applyFilter(isPreview, radius * sharpness > 0 ? sharpen : null);
  };

  // antd Slider does not forward aria props to its handle, so set them on the rendered handles (sharpness, radius)
  const describeSliderHandles = (container: HTMLDivElement | null) => {
    const labels = [t.sharpness, t.radius];

    container?.querySelectorAll('[role="slider"]').forEach((handle, i) => {
      handle.setAttribute('aria-label', labels[i]);
      handle.setAttribute('aria-describedby', hintId);
    });
  };

  const renderContent = () => (
    <div ref={describeSliderHandles}>
      <div className={styles.field}>
        <span className={styles.label}>{t.sharpness}</span>
        <InputNumber
          aria-describedby={hintId}
          aria-label={t.sharpness}
          className={styles.input}
          controls={false}
          max={20}
          min={0}
          onBlur={() => handleSharp(true)}
          onChange={(val) => setSharpness(val ?? sharpness)}
          type="number"
          value={sharpness}
        />
        <Slider
          className={styles.slider}
          marks={{ 0: '0', 20: '20' }}
          max={20}
          min={0}
          onChange={setSharpness}
          onChangeComplete={() => handleSharp(true)}
          value={sharpness}
        />
      </div>
      <div className={styles.field}>
        <span className={styles.label}>{t.radius}</span>
        <InputNumber
          aria-describedby={hintId}
          aria-label={t.radius}
          className={styles.input}
          controls={false}
          max={100}
          min={0}
          onBlur={() => handleSharp(true)}
          onChange={(val) => setSharpRadius(val ?? sharpRadius)}
          precision={0}
          type="number"
          value={sharpRadius}
        />
        <Slider
          className={styles.slider}
          marks={{ 0: '0', 100: '100' }}
          max={100}
          min={0}
          onChange={setSharpRadius}
          onChangeComplete={() => handleSharp(true)}
          value={sharpRadius}
        />
      </div>
      <p className={styles.hint} id={hintId}>
        {t.sharpen_hint}
      </p>
    </div>
  );

  return (
    <ImageEditComparePanel
      compareBase64={compareBase64}
      content={renderContent()}
      contentHeight={280}
      contentWidth={330}
      displayBase64={displayBase64}
      onClose={cancel}
      onOk={() => handleSharp(false)}
      setState={setState}
      state={state}
      title={t.sharpen}
    />
  );
};

export default Sharpen;

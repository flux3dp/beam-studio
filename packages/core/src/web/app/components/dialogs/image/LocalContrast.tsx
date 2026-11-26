import React, { useEffect, useMemo, useRef, useState } from 'react';

import { InputNumber, Slider } from 'antd';

import progressCaller from '@core/app/actions/progress-caller';
import imageEdit from '@core/helpers/image-edit';
import { applyLocalContrast, getLocalContrastTileGrid } from '@core/helpers/image-edit-panel/local-contrast';
import useI18n from '@core/helpers/useI18n';

import ImageEditComparePanel from './ImageEditComparePanel';
import styles from './index.module.scss';
import { useImageEdit } from './useImageEdit';

const MIN_STRENGTH = 0;
const MAX_STRENGTH = 4;
const STRENGTH_STEP = 0.1;
const DEFAULT_STRENGTH = 2;

interface LocalContrastProps {
  element: SVGImageElement;
  onClose: () => void;
  src: string;
}

export const LocalContrast = ({ element, onClose, src }: LocalContrastProps) => {
  const t = useI18n().beambox.photo_edit_panel;
  const [strength, setStrength] = useState(DEFAULT_STRENGTH);
  const { calculateImageData, compareBase64, displayBase64, setState, state } = useImageEdit(element, src);
  // From the element's size on the canvas, so the preview and the full-size image share one grid.
  const grid = useMemo(() => getLocalContrastTileGrid(element), [element]);
  const previewRequest = useRef(0);

  const handleLocalContrast = async (isPreview: boolean, value = strength): Promise<void> => {
    // Strength 0 means "off": CLAHE with a small clip limit still changes the picture, so skip it.
    if (value <= 0) {
      if (isPreview) {
        previewRequest.current += 1;
        setState({ displaySrc: state.previewSrc });
      } else {
        onClose();
      }

      return;
    }

    const requestId = isPreview ? (previewRequest.current += 1) : 0;

    progressCaller.openNonstopProgress({ id: 'photo-edit-processing', message: t.processing });

    try {
      const newImgUrl = await applyLocalContrast(isPreview ? state.previewSrc : src, value, grid);

      if (isPreview) {
        // A later request (the slider moved again meanwhile) owns the preview now.
        if (requestId === previewRequest.current) setState({ displaySrc: newImgUrl });
        else URL.revokeObjectURL(newImgUrl);

        return;
      }

      const result = await calculateImageData(newImgUrl);

      imageEdit.addBatchCommand('Local Contrast', element, {
        origImage: newImgUrl,
        'xlink:href': result,
      });
      onClose();
    } catch (error) {
      console.error('Error when applying local contrast', error);
    } finally {
      progressCaller.popById('photo-edit-processing');
    }
  };

  // The dialog opens with a non-zero strength, so show its effect as soon as the preview image is ready
  // (useImageEdit sets imageWidth together with previewSrc).
  const isPreviewReady = state.imageWidth > 0;

  useEffect(() => {
    if (isPreviewReady) handleLocalContrast(true);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [isPreviewReady]);

  const renderContent = () => (
    <div className={styles.field}>
      <span className={styles.label}>{t.local_contrast_strength}</span>
      <InputNumber
        className={styles.input}
        controls={false}
        max={MAX_STRENGTH}
        min={MIN_STRENGTH}
        onBlur={() => handleLocalContrast(true)}
        onChange={(val) => setStrength(val ?? strength)}
        step={STRENGTH_STEP}
        type="number"
        value={strength}
      />
      <Slider
        className={styles.slider}
        max={MAX_STRENGTH}
        min={MIN_STRENGTH}
        onChange={setStrength}
        onChangeComplete={(val) => handleLocalContrast(true, val)}
        step={STRENGTH_STEP}
        value={strength}
      />
    </div>
  );

  return (
    <ImageEditComparePanel
      compareBase64={compareBase64}
      content={renderContent()}
      contentHeight={78}
      contentWidth={330}
      displayBase64={displayBase64}
      onClose={onClose}
      onOk={() => handleLocalContrast(false)}
      setState={setState}
      state={state}
      title={t.local_contrast}
    />
  );
};

export default LocalContrast;

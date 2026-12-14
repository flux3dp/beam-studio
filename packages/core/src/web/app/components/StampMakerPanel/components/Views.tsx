import React, { useCallback, useState } from 'react';

import Die from '@core/app/components/common/StampPreview/Die';
import Impression from '@core/app/components/common/StampPreview/Impression';
import type { Mode } from '@core/app/components/common/StampPreview/Modes';
import Photo from '@core/app/components/common/StampPreview/Photo';
import previewStyles from '@core/app/components/common/StampPreview/StampPreview.module.scss';
import useI18n from '@core/helpers/useI18n';

import styles from '../index.module.scss';

import { bitmapModel, type BitmapStamp, paintBitmap } from './bitmap';
import Proof from './Proof';
import proofStyles from './Proof.module.scss';

interface ViewsProps {
  bitmap: BitmapStamp | null;
  mode: Mode;
  src: string;
}

export default function Views({ bitmap, mode, src }: ViewsProps) {
  const { image_stamp, stamp_ui } = useI18n().support;
  const [proof, setProof] = useState(false);
  const [original, setOriginal] = useState(false);
  const photo = mode === 'photo';
  const selected = photo ? original : proof;
  const select = photo ? setOriginal : setProof;
  const createModel = useCallback(() => bitmap && bitmapModel(bitmap), [bitmap]);
  const paint = useCallback(
    (canvas: HTMLCanvasElement) => {
      if (bitmap) paintBitmap(canvas, bitmap);
    },
    [bitmap],
  );

  return (
    <div className={styles.overlay} hidden={mode === 'design'}>
      <div className={previewStyles.split}>
        <div className={previewStyles.visual}>
          {mode === '3d' && bitmap && <Die createModel={createModel} inspect />}
          {(mode === 'imprint' || photo) && (
            <div className={proofStyles.switch}>
              <button aria-pressed={!selected} onClick={() => select(false)} type="button">
                {photo ? stamp_ui.proof : stamp_ui.ink_preview}
              </button>
              <button aria-pressed={selected} onClick={() => select(true)} type="button">
                {photo ? image_stamp.original : stamp_ui.proof}
              </button>
            </div>
          )}
          {mode === 'imprint' && bitmap && !proof && <Impression paint={paint} />}
          {bitmap && ((mode === 'imprint' && proof) || (photo && !original)) && <Proof bitmap={bitmap} />}
          {photo && original && (
            <div className={previewStyles.stage}>
              <img alt={image_stamp.original} className={styles.original} draggable={false} src={src} />
            </div>
          )}
        </div>
        <Photo active={photo} hint={original ? image_stamp.compare : undefined} />
      </div>
    </div>
  );
}

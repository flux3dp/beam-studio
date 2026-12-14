import React, { useCallback } from 'react';

import Die from '@core/app/components/common/StampPreview/Die';
import Impression from '@core/app/components/common/StampPreview/Impression';
import type { Mode } from '@core/app/components/common/StampPreview/Modes';
import Photo from '@core/app/components/common/StampPreview/Photo';
import previewStyles from '@core/app/components/common/StampPreview/StampPreview.module.scss';
import { PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import useI18n from '@core/helpers/useI18n';

import styles from '../index.module.scss';

import { bitmapModel, type BitmapStamp, paintBitmap } from './bitmap';

interface ViewsProps {
  bitmap: BitmapStamp | null;
  mode: Mode;
  src: string;
}

export default function Views({ bitmap, mode, src }: ViewsProps) {
  const { image_stamp } = useI18n().support;
  const createModel = useCallback(() => bitmap && bitmapModel(bitmap), [bitmap]);
  const paint = useCallback(
    (canvas: HTMLCanvasElement) => {
      if (bitmap) paintBitmap(canvas, bitmap, 'paper');
    },
    [bitmap],
  );

  return (
    <div className={styles.overlay} hidden={mode === 'design'}>
      <div className={previewStyles.split}>
        <div className={previewStyles.visual}>
          {mode === '3d' && bitmap && <Die createModel={createModel} />}
          {mode === 'imprint' && bitmap && <Impression paint={paint} />}
          {mode === 'photo' && (
            <>
              <PreviewHeading heading={image_stamp.original} />
              <div className={previewStyles.stage}>
                <img alt={image_stamp.original} className={styles.original} draggable={false} src={src} />
              </div>
            </>
          )}
        </div>
        <Photo active={mode === 'photo'} hint={image_stamp.compare} />
      </div>
    </div>
  );
}

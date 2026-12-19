import React, { memo, useCallback, useEffect, useRef, useState } from 'react';

import { Radio, Spin } from 'antd';

import Die from '@core/app/components/common/StampPreview/Die';
import Impression from '@core/app/components/common/StampPreview/Impression';
import Modes, { type Mode } from '@core/app/components/common/StampPreview/Modes';
import Photo from '@core/app/components/common/StampPreview/Photo';
import styles from '@core/app/components/common/StampPreview/StampPreview.module.scss';
import { PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import { useStorageStore } from '@core/app/stores/storageStore';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';

import { PREVIEW_COLORS } from '../constants';
import useStampStore from '../useStampStore';

import { buildModel } from './stampPreview/model';
import { dimensions, paintSurface } from './stampPreview/surface';
import useStampSurface from './stampPreview/useStampSurface';

interface PreviewProps {
  mode: Mode;
  onChange: (mode: Mode) => void;
}

const Preview = ({ mode, onChange }: PreviewProps): React.JSX.Element => {
  const [kraft, setKraft] = useState(false);
  const previewSvg = useStampStore((s) => s.previewSvg);
  const isPending = useStampStore((s) => s.pendingTemplateId !== null);
  const { flipHorizontal, shape, sizeRatio } = useStampSurface();
  const containerRef = useRef<HTMLDivElement>(null);

  const createModel = useCallback(
    () => shape && buildModel({ flipHorizontal, shape, sizeRatio }),
    [flipHorizontal, shape, sizeRatio],
  );
  const paint = useCallback(
    (canvas: HTMLCanvasElement) => {
      if (shape) paintSurface(canvas, { flipHorizontal, shape, sizeRatio }, 'paper');
    },
    [flipHorizontal, shape, sizeRatio],
  );

  useEffect(() => {
    const container = containerRef.current;

    if (!container) return;

    container.replaceChildren();

    if (previewSvg) {
      const clone = previewSvg.cloneNode(true) as SVGSVGElement;

      clone.setAttribute('width', '100%');
      clone.setAttribute('height', '100%');
      container.appendChild(clone);
    }
  }, [previewSvg, mode]);

  const {
    stamp_generator: t,
    support: { stamp },
  } = useI18n();
  const isInch = useStorageStore((s) => s.isInch);
  const format = (mm: number) => (isInch ? units.convertUnit(mm, 'inch', 'mm', 2) : mm.toFixed(1));
  const size = shape && dimensions(shape, sizeRatio);
  const headings = { '3d': stamp.model, design: undefined, imprint: stamp.ink, photo: undefined };

  return (
    <div className={styles.container} data-stamp-preview={mode}>
      <div className={styles.split}>
        <div className={styles.visual}>
          <PreviewHeading heading={headings[mode]}>
            {size && `${format(size.width)} × ${format(size.height)}\u00A0${isInch ? 'in' : 'mm'}`}
          </PreviewHeading>
          {(mode === 'design' || mode === 'photo') && <div className={styles.canvas} ref={containerRef} />}
          {mode === 'design' && (
            <div className={styles.legend}>
              <div className={styles['legend-entry']}>
                <span className={styles['legend-swatch']} style={{ backgroundColor: PREVIEW_COLORS.engrave }} />
                <span>{t.legend.engrave}</span>
              </div>
              <div className={styles['legend-entry']}>
                <span className={styles['legend-swatch']} style={{ border: `1px dashed ${PREVIEW_COLORS.cut}` }} />
                <span>{t.legend.cut}</span>
              </div>
              {flipHorizontal && <div className={styles['legend-entry']}>↔ {t.legend.mirrored}</div>}
            </div>
          )}
          {mode === '3d' && shape && <Die createModel={createModel} />}
          {mode === 'imprint' && shape && (
            <>
              <div className={kraft ? styles.kraft : undefined} style={{ display: 'contents' }}>
                <Impression paint={paint} />
              </div>
              <div className={styles.paperChoice}>
                <Radio.Group
                  onChange={(event) => setKraft(event.target.value)}
                  options={[
                    { label: t.basic.white_paper, value: false },
                    { label: t.basic.kraft, value: true },
                  ]}
                  optionType="button"
                  value={kraft}
                />
              </div>
            </>
          )}
          {isPending && (
            <div className={styles.loading}>
              <Spin />
            </div>
          )}
        </div>
        <Photo active={mode === 'photo'} />
      </div>
      <Modes mode={mode} onChange={onChange} />
    </div>
  );
};

Preview.displayName = 'Preview';

export default memo(Preview);

import React, { memo, useEffect, useRef, useState } from 'react';

import { CameraOutlined, CodeSandboxOutlined, EditOutlined } from '@ant-design/icons';
import { Spin } from 'antd';

import { PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import StampIcon from '@core/app/icons/action-panel/stamp.svg';
import { useStorageStore } from '@core/app/stores/storageStore';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';

import { PREVIEW_COLORS } from '../constants';
import useStampStore from '../useStampStore';

import styles from './Preview.module.scss';
import Die from './stampPreview/Die';
import Impression from './stampPreview/Impression';
import Photo from './stampPreview/Photo';
import { dimensions } from './stampPreview/surface';
import useStampSurface from './stampPreview/useStampSurface';

type Mode = '3d' | 'design' | 'imprint' | 'photo';

const Preview = (): React.JSX.Element => {
  const previewSvg = useStampStore((s) => s.previewSvg);
  const isPending = useStampStore((s) => s.pendingTemplateId !== null);
  const { flipHorizontal, shape, sizeRatio } = useStampSurface();
  const containerRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>('design');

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
    global,
    stamp_generator: t,
    support: { stamp },
  } = useI18n();
  const isInch = useStorageStore((s) => s.isInch);
  const format = (mm: number) => (isInch ? units.convertUnit(mm, 'inch', 'mm', 2) : mm.toFixed(1));
  const size = shape && dimensions(shape, sizeRatio);
  const headings = { '3d': stamp.model, design: undefined, imprint: stamp.ink, photo: undefined };
  const modes = [
    { icon: <EditOutlined />, id: 'design', label: stamp.design },
    { icon: <CodeSandboxOutlined />, id: '3d', label: '3D' },
    { icon: <CameraOutlined />, id: 'photo', label: stamp.photo },
    { icon: <StampIcon />, id: 'imprint', label: stamp.imprint },
  ] as const;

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
          {mode === '3d' && shape && <Die />}
          {mode === 'imprint' && shape && <Impression />}
          {isPending && (
            <div className={styles.loading}>
              <Spin />
            </div>
          )}
        </div>
        <Photo active={mode === 'photo'} />
      </div>
      <div aria-label={global.preview} className={styles.modes} role="group">
        {modes.map(({ icon, id, label }) => (
          <button aria-pressed={id === mode} data-mode={id} key={id} onClick={() => setMode(id)} type="button">
            <span aria-hidden>{icon}</span>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
};

Preview.displayName = 'Preview';

export default memo(Preview);

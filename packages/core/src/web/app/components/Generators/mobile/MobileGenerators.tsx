import React, { memo, useCallback, useRef } from 'react';

import layoutConstants from '@core/app/constants/layout-constants';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import FloatingPanel from '@core/app/widgets/FloatingPanel';
import type { FloatingPanelHandle } from '@core/app/widgets/FloatingPanel';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import useI18n from '@core/helpers/useI18n';

import { getGenerators } from '../generators.config';
import Browser from '../Projects/Browser';

import styles from './MobileGenerators.module.scss';

const MobileGenerators = memo(() => {
  const t = useI18n().generators;
  const workarea = useWorkarea();
  const { setDrawerMode } = useCanvasStore();
  const isInnerEngraving = useInnerEngravingActive();
  const generators = getGenerators({ isInnerEngraving, isMobile: true, workarea });
  const anchors = [0, window.innerHeight - layoutConstants.menubarHeight];
  const panel = useRef<FloatingPanelHandle>(null);
  const onReady = useCallback((handle: FloatingPanelHandle) => {
    panel.current = handle;
  }, []);
  const scrollToTop = useCallback(() => panel.current?.scrollTo({ top: 0 }), []);

  const handleItemClick = (onClick: () => void) => {
    setDrawerMode('none');
    onClick();
  };

  const handleClose = () => {
    setDrawerMode('none');
  };

  return (
    <FloatingPanel anchors={anchors} className={styles.panel} onClose={handleClose} onReady={onReady} title={t.title}>
      <div className={styles.content}>
        <Browser
          generators={generators}
          listClass={styles.list}
          onClose={() => setDrawerMode('none')}
          onNavigate={scrollToTop}
          renderTool={(generator) => (
            <div
              aria-describedby={`mobile-generator-${generator.id}-description`}
              aria-labelledby={`mobile-generator-${generator.id}-title`}
              className={styles.item}
              key={generator.id}
              onClick={() => handleItemClick(generator.onClick)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleItemClick(generator.onClick);
                }
              }}
              role="button"
              tabIndex={0}
            >
              <span aria-hidden className={styles.icon}>
                {generator.icon}
              </span>
              <span className={styles.text}>
                <span className={styles.label} id={`mobile-generator-${generator.id}-title`}>
                  {t[generator.titleKey]}
                </span>
                <span className={styles.description} id={`mobile-generator-${generator.id}-description`}>
                  {t.descriptions[generator.descriptionKey]}
                </span>
              </span>
            </div>
          )}
          restricted={isInnerEngraving}
        />
      </div>
    </FloatingPanel>
  );
});

export default MobileGenerators;

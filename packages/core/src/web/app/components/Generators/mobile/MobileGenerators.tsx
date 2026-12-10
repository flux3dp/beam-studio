import React, { memo } from 'react';

import layoutConstants from '@core/app/constants/layout-constants';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import FloatingPanel from '@core/app/widgets/FloatingPanel';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import useI18n from '@core/helpers/useI18n';

import { getGenerators } from '../generators.config';

import styles from './MobileGenerators.module.scss';

const MobileGenerators = memo(() => {
  const t = useI18n().generators;
  const workarea = useWorkarea();
  const { setDrawerMode } = useCanvasStore();
  const generators = getGenerators({ isMobile: true, workarea });
  const anchors = [0, window.innerHeight - layoutConstants.menubarHeight];

  const handleItemClick = (onClick: () => void) => {
    setDrawerMode('none');
    onClick();
  };

  const handleClose = () => {
    setDrawerMode('none');
  };

  return (
    <FloatingPanel anchors={anchors} className={styles.panel} onClose={handleClose} title={t.title}>
      <div className={styles.content}>
        <div className={styles.list}>
          {generators.map((generator) => (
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
          ))}
        </div>
      </div>
    </FloatingPanel>
  );
});

export default MobileGenerators;

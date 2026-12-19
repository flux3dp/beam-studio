import React, { memo, use } from 'react';

import { CloseOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { DrawerExit } from '@core/app/widgets/drawerExit';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import useI18n from '@core/helpers/useI18n';

import { getGenerators } from './generators.config';
import styles from './Generators.module.scss';
import Browser from './Projects/Browser';

const Generators = memo(() => {
  const {
    alert: { close: closeLabel },
    generators: t,
  } = useI18n();
  const { setDrawerMode } = useCanvasStore();
  const waitForExit = use(DrawerExit);
  const workarea = useWorkarea();
  const isInnerEngraving = useInnerEngravingActive();
  const generators = getGenerators({ isInnerEngraving, isMobile: false, workarea });

  const handleItemClick = async (onClick: () => void) => {
    // Register before closing so the drawer restores focus before the dialog takes it.
    const closed = waitForExit?.();

    setDrawerMode('none');

    if (!closed || (await closed)) onClick();
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h2 className={styles.title}>{t.title}</h2>
        <div className={styles.actions}>
          <Button
            aria-label={closeLabel}
            className={styles['icon-button']}
            icon={<CloseOutlined />}
            onClick={() => setDrawerMode('none')}
            shape="circle"
            type="text"
          />
        </div>
      </div>
      <Browser
        generators={generators}
        listClass={styles.list}
        onClose={() => setDrawerMode('none')}
        renderTool={(generator) => (
          <div
            aria-describedby={`generator-${generator.id}-description`}
            aria-labelledby={`generator-${generator.id}-title`}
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
              <span className={styles.label} id={`generator-${generator.id}-title`}>
                {t[generator.titleKey]}
              </span>
              <span className={styles.description} id={`generator-${generator.id}-description`}>
                {t.descriptions[generator.descriptionKey]}
              </span>
            </span>
          </div>
        )}
        restricted={isInnerEngraving}
      />
    </div>
  );
});

export default Generators;

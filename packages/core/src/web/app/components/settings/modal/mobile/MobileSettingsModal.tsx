import React, { memo, useMemo } from 'react';

import { Button } from 'antd';

import DraggableModal from '@core/app/widgets/DraggableModal';
import useI18n from '@core/helpers/useI18n';

import SettingsContent from '../SettingsContent';
import type { CommonSettingProps, SettingCategory, SettingCategoryConfig } from '../types';

import MobileCategoryTabs from './MobileCategoryTabs';
import styles from './MobileSettingsModal.module.scss';

interface Props {
  categoryConfigs: SettingCategoryConfig[];
  commonProps: CommonSettingProps;
  currentCategoryConfig: SettingCategoryConfig | undefined;
  /** Shown above the footer buttons */
  footerNotice?: React.ReactNode;
  isAllValid: boolean;
  onApply: () => void;
  onApplyPointerCancel?: () => void;
  /** Before the field being edited blurs, so a correction caused by this press can stop it */
  onApplyPointerDown?: () => void;
  onCancel: () => void;
  onContentKeyDown?: (e: React.KeyboardEvent) => void;
  /** X and Esc */
  onRequestClose?: () => void;
  onReset: () => Promise<void>;
  selectedCategory: SettingCategory;
  setSelectedCategory: (category: SettingCategory) => void;
}

const MobileSettingsPanel = memo(
  ({
    categoryConfigs,
    commonProps,
    currentCategoryConfig,
    footerNotice,
    isAllValid,
    onApply,
    onApplyPointerCancel,
    onApplyPointerDown,
    onCancel,
    onContentKeyDown,
    onRequestClose,
    onReset,
    selectedCategory,
    setSelectedCategory,
  }: Props): React.JSX.Element => {
    const lang = useI18n();
    const mobileCommonProps = useMemo(() => ({ ...commonProps, onReset }), [commonProps, onReset]);

    return (
      <DraggableModal
        footer={
          <div className={styles['mobile-modal-footer-wrap']}>
            {footerNotice}
            <div className={styles['mobile-modal-footer']}>
              <Button onClick={onCancel}>{lang.settings.cancel}</Button>
              <Button
                disabled={!isAllValid}
                onClick={onApply}
                onPointerCancel={onApplyPointerCancel}
                onPointerDown={onApplyPointerDown}
                type="primary"
              >
                {lang.settings.done}
              </Button>
            </div>
          </div>
        }
        maskClosable={false}
        onCancel={onRequestClose ?? onCancel}
        open
        scrollableContent
        title={<div className={styles['mobile-modal-title']}>{lang.settings.caption}</div>}
        width="calc(100vw - 32px)"
        wrapClassName={styles['mobile-modal-wrap']}
      >
        <div className={styles['mobile-container']} onKeyDown={onContentKeyDown}>
          <MobileCategoryTabs
            categories={categoryConfigs}
            onCategorySelect={setSelectedCategory}
            selectedCategory={selectedCategory}
          />
          <div className={styles['mobile-settings-content']}>
            <SettingsContent
              category={selectedCategory}
              categoryConfig={currentCategoryConfig}
              commonProps={mobileCommonProps}
              isMobile
            />
          </div>
        </div>
      </DraggableModal>
    );
  },
);

export default MobileSettingsPanel;

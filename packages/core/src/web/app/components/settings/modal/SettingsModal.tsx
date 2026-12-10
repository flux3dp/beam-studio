import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { Button, theme } from 'antd';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import alertConstants from '@core/app/constants/alert-constants';
import { supportedLangs } from '@core/app/lang';
import { useIsMobile } from '@core/app/stores/screenStore';
import DraggableModal from '@core/app/widgets/DraggableModal';
import autoSaveHelper from '@core/helpers/auto-save-helper';
import i18n from '@core/helpers/i18n';
import storage from '@core/implementations/storage';
import type { AutoSaveConfig } from '@core/interfaces/AutoSaveConfig';
import type { ILang } from '@core/interfaces/ILang';

import { hasIpWarning } from '../categories/Connection/ipWarnings';
import type { SettingUnitInputProps } from '../shared';
import { useSettingStore } from '../shared';

import { getCategoryConfigs } from './constants';
import SettingsSidebar from './desktop/SettingsSidebar';
import MobileSettingsPanel from './mobile/MobileSettingsModal';
import SettingsContent from './SettingsContent';
import styles from './SettingsModal.module.scss';
import { SettingCategory } from './types';

interface SettingsModalProps {
  initialCategory?: SettingCategory;
  onClose: () => void;
}

const SettingsModal = ({
  initialCategory = SettingCategory.GENERAL,
  onClose,
}: SettingsModalProps): React.JSX.Element => {
  const isMobile = useIsMobile();
  const [lang, setLang] = useState<ILang>(i18n.lang);
  const [selectedCategory, setSelectedCategory] = useState<SettingCategory>(initialCategory);
  const [editingAutosaveConfig, setEditingAutosaveConfig] = useState<AutoSaveConfig>(autoSaveHelper.getConfig());
  const [warnings, setWarnings] = useState<Record<string, string>>({});
  const previousActiveLang = useMemo(() => i18n.getActiveLang(), []);

  const { getConfig, resetChanges, setIpDraft, updateToStorage } = useSettingStore();
  const { token } = theme.useToken();
  const defaultUnit = getConfig('default-units');

  const unitInputProps: Partial<SettingUnitInputProps> = useMemo(() => {
    const isInch = defaultUnit === 'inches';

    return {
      isInch,
      precision: isInch ? 4 : 2,
      step: isInch ? 2.54 : 1,
      unit: isInch ? 'in' : 'mm',
    };
  }, [defaultUnit]);

  const categoryConfigs = useMemo(
    () => getCategoryConfigs(lang, { isMobile }).filter((cat) => cat.visible !== false),
    [lang, isMobile],
  );
  const currentCategoryConfig = categoryConfigs.find((c) => c.key === selectedCategory);

  // the IP list draft starts again from storage in each opening
  useEffect(() => {
    setIpDraft(null);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  const changeActiveLang = useCallback((value: string): void => {
    i18n.setActiveLang(value);
    setLang(i18n.lang);
  }, []);

  const handleReset = async (): Promise<void> => {
    // The message opens with its question on a line of its own: that line is the alert's title
    const [question, ...consequences] = lang.settings.confirm_reset.split('\n');
    const hasTitle = consequences.length > 0;

    // The app's own alert, not window.confirm: that one looked like a message from the browser, and
    // Enter confirmed it. Here the button names what it does and Cancel is the default.
    alertCaller.popUp({
      buttonLabels: [lang.settings.reset_now],
      buttonType: alertConstants.CUSTOM_CANCEL,
      callbacks: async () => {
        storage.clearAllExceptIP();
        localStorage.clear();
        await autoSaveHelper.applyDefaultConfig();
        onClose();
        window.location.hash = '#';
        window.location.reload();
      },
      caption: hasTitle ? question : undefined,
      id: 'confirm-reset',
      message: hasTitle ? consequences.join('\n') : question,
      messageIcon: 'warning',
      primaryButtonIndex: 1,
    });
  };

  const handleApply = (): void => {
    updateToStorage();
    autoSaveHelper.setConfig(editingAutosaveConfig);
    onClose();
  };

  const handleCancel = (): void => {
    i18n.setActiveLang(previousActiveLang);
    resetChanges();
    onClose();
  };

  const hasWarnings = Object.keys(warnings).length > 0;

  const commonProps = useMemo(
    () => ({
      changeActiveLang,
      editingAutosaveConfig,
      setEditingAutosaveConfig,
      setWarnings,
      supportedLangs,
      unitInputProps,
      warnings,
    }),
    [changeActiveLang, editingAutosaveConfig, unitInputProps, warnings],
  );

  // an invalid IP keeps Apply disabled; say where it is when another category is shown
  const footerNotice =
    selectedCategory !== SettingCategory.CONNECTION && hasIpWarning(warnings) ? (
      <div className={styles['footer-notice']} style={{ color: token.colorError }}>
        {sprintf(lang.settings.check_ip_addresses, { category: lang.settings.groups.connection })}
      </div>
    ) : null;

  const footer = (
    <div className={styles['footer-wrap']}>
      {footerNotice}
      <div className={styles.footer}>
        <div className={styles['left-buttons']}>
          <Button onClick={handleReset}>{lang.settings.reset_now}</Button>
        </div>
        <div className={styles['right-buttons']}>
          <Button onClick={handleCancel}>{lang.settings.cancel}</Button>
          <Button disabled={hasWarnings} onClick={handleApply} type="primary">
            {lang.settings.done}
          </Button>
        </div>
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <MobileSettingsPanel
        categoryConfigs={categoryConfigs}
        commonProps={commonProps}
        currentCategoryConfig={currentCategoryConfig}
        footerNotice={footerNotice}
        isAllValid={!hasWarnings}
        onApply={handleApply}
        onCancel={handleCancel}
        onReset={handleReset}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
      />
    );
  }

  return (
    <DraggableModal
      footer={footer}
      maskClosable={false}
      onCancel={handleCancel}
      open
      scrollableContent
      title={lang.topbar.menu.preferences}
      width={860}
      wrapClassName={styles['modal-wrap']}
    >
      <div className={styles.container}>
        <SettingsSidebar
          categories={categoryConfigs}
          onCategorySelect={setSelectedCategory}
          selectedCategory={selectedCategory}
        />
        <SettingsContent category={selectedCategory} categoryConfig={currentCategoryConfig} commonProps={commonProps} />
      </div>
    </DraggableModal>
  );
};

export const showSettingsModal = (initialCategory?: SettingCategory, scrollToId?: string): void => {
  if (!isIdExist('settings-modal')) {
    addDialogComponent(
      'settings-modal',
      <SettingsModal initialCategory={initialCategory} onClose={() => popDialogById('settings-modal')} />,
    );

    if (scrollToId) {
      // let the modal mount before scrolling the option into view
      setTimeout(() => {
        document.getElementById(scrollToId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 300);
    }
  }
};

export default SettingsModal;

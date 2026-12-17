import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { Alert, Button, theme } from 'antd';
import { isDeepEqual } from 'remeda';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { confirmRetentionChange } from '@core/app/components/JobHistory/actions';
import alertConstants from '@core/app/constants/alert-constants';
import { supportedLangs } from '@core/app/lang';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import DraggableModal from '@core/app/widgets/DraggableModal';
import autoSaveHelper from '@core/helpers/auto-save-helper';
import { eraseForReset } from '@core/helpers/browserCopies/service';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import { destroyJobHistory } from '@core/helpers/job-history/repository';
import { clearLibraryStorage } from '@core/helpers/myAssets/libraryStorage';
import storage from '@core/implementations/storage';
import type { AutoSaveConfig } from '@core/interfaces/AutoSaveConfig';
import type { ILang } from '@core/interfaces/ILang';

import { hasIpWarning } from '../categories/Connection/ipWarnings';
import type { SettingUnitInputProps } from '../shared';
import { useSettingStore } from '../shared';
import { useApplyGuardStore } from '../shared/hooks/useApplyGuardStore';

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

/** Web reset: erase the browser copies, offering Retry until it works or the user cancels */
const eraseBrowserCopiesWithRetry = async (): Promise<boolean> => {
  while (!(await eraseForReset())) {
    const { browser_copies: t } = i18n.lang;
    const isRetry = await new Promise<boolean>((resolve) => {
      alertCaller.popUp({
        buttonLabels: [t.retry],
        buttonType: alertConstants.CUSTOM_CANCEL,
        callbacks: () => resolve(true),
        caption: t.clear_failed,
        id: 'reset-browser-copies-failed',
        message: '',
        messageIcon: 'error',
        onCancel: () => resolve(false),
        onClose: () => resolve(false),
      });
    });

    if (!isRetry) return false;
  }

  return true;
};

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

  const [applyFailed, setApplyFailed] = useState(false);
  const { beamboxPreferenceChanges, getConfig, hasChanges, resetChanges, setPreference, updateToStorage } =
    useSettingStore();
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

  // each opening starts from what is saved: nothing staged, the IP list draft read again
  useEffect(() => {
    resetChanges();
    useApplyGuardStore.getState().reset();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  const changeActiveLang = useCallback((value: string): void => {
    i18n.setActiveLang(value);
    setLang(i18n.lang);
  }, []);

  const handleReset = async (): Promise<void> => {
    // The message opens with its question on a line of its own: that line is the alert's title
    const [question, ...resetConsequences] = lang.settings.confirm_reset.split('\n');
    // Elements > My Assets lives in the same profile storage and goes with it; the web also keeps
    // drafts and recent copies in the browser, and the reset removes them too
    const consequences = [
      ...resetConsequences,
      lang.my_assets.reset_consequence,
      ...(isWeb() ? [lang.browser_copies.reset_notice] : []),
    ];
    const hasTitle = resetConsequences.length > 0;

    // The app's own alert, not window.confirm: that one looked like a message from the browser, and
    // Enter confirmed it. Here the button names what it does and Cancel is the default.
    alertCaller.popUp({
      buttonLabels: [lang.settings.reset_now],
      buttonType: alertConstants.CUSTOM_CANCEL,
      callbacks: async () => {
        // erased first and awaited: if it fails, Retry stays on screen and nothing is reset yet
        if (isWeb() && !(await eraseBrowserCopiesWithRetry())) return;

        storage.clearAllExceptIP();

        try {
          clearLibraryStorage();
        } catch (error) {
          // localStorage.clear() below takes it in any case
          console.error('Failed to clear the My Assets library:', error);
        }

        localStorage.clear();
        // local job history goes with the profile (saved design files are never touched)
        await destroyJobHistory().catch((error) => console.error('Failed to clear job history', error));
        await autoSaveHelper.applyDefaultConfig();
        onClose();
        window.location.hash = '#';
        window.location.reload();
      },
      caption: hasTitle ? question : undefined,
      id: 'confirm-reset',
      message: hasTitle ? consequences.join('\n') : [question, ...consequences].join('\n'),
      messageIcon: 'warning',
      primaryButtonIndex: 1,
    });
  };

  // pressing Apply blurs a field being edited; a value corrected by that blur is shown, not saved unseen
  const handleApplyPointerDown = (): void => useApplyGuardStore.getState().markApplyPressed();
  const handleApplyPointerCancel = (): void => useApplyGuardStore.getState().reset();

  const applyStaged = (): void => {
    const { failedKeys } = updateToStorage();
    let isAutoSaveFailed = false;

    // written last, as before; skipped once it is saved, so a retry writes only what failed
    if (!isDeepEqual(editingAutosaveConfig, autoSaveHelper.getConfig())) {
      try {
        autoSaveHelper.setConfig(editingAutosaveConfig);
      } catch (error) {
        console.error('Failed to save auto save config:', error);
        isAutoSaveFailed = true;
      }
    }

    if (failedKeys.length > 0 || isAutoSaveFailed) {
      setApplyFailed(true);

      return;
    }

    setApplyFailed(false);
    resetChanges();
    onClose();
  };

  const handleApply = (): void => {
    // the corrected field is on screen with its note; the next Apply saves
    if (useApplyGuardStore.getState().consumeApplyClick()) return;

    const savedLimit = useGlobalPreferenceStore.getState().work_manager_max_files;
    const stagedLimit = beamboxPreferenceChanges?.work_manager_max_files;

    // a lower job history limit deletes saved jobs: confirmed first; Cancel keeps the limit and the jobs
    if (stagedLimit !== undefined && stagedLimit < savedLimit) {
      void confirmRetentionChange(stagedLimit).then((confirmed) => {
        if (confirmed) applyStaged();
        else setPreference('work_manager_max_files', savedLimit);
      });

      return;
    }

    applyStaged();
  };

  const handleCancel = (): void => {
    i18n.setActiveLang(previousActiveLang);
    resetChanges();
    onClose();
  };

  const isDirty = (): boolean =>
    hasChanges() ||
    !isDeepEqual(editingAutosaveConfig, autoSaveHelper.getConfig()) ||
    i18n.getActiveLang() !== previousActiveLang;

  // X and Esc: close straight away when nothing would be lost, otherwise ask first.
  // The footer Cancel button still discards without asking.
  const handleRequestClose = (): void => {
    const previousFocus = document.activeElement as HTMLElement | null;

    // a field being edited saves its text on blur; do that before deciding
    previousFocus?.blur?.();

    if (!isDirty()) {
      handleCancel();

      return;
    }

    const keepEditing = () => previousFocus?.focus?.();

    alertCaller.popUp({
      buttonLabels: [lang.image_edit_panel.discard, lang.image_edit_panel.keep_editing],
      callbacks: [handleCancel, keepEditing],
      caption: lang.settings.discard_unapplied_changes,
      id: 'settings-discard-unapplied-changes',
      message: '',
      // Esc keeps editing
      onClose: keepEditing,
      primaryButtonIndex: 1,
    });
  };

  // Esc that closes an open select belongs to the select, not to Preferences
  const handleContentKeyDown = (e: React.KeyboardEvent): void => {
    // Navigation and edit shortcuts in the panel must not reach the retained canvas selection.
    if (
      e.key !== 'Tab' &&
      (e.key !== 'Escape' || (e.target as HTMLElement).getAttribute?.('aria-expanded') === 'true')
    ) {
      e.stopPropagation();
    }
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
  const ipReminder =
    selectedCategory !== SettingCategory.CONNECTION && hasIpWarning(warnings) ? (
      <div className={styles['footer-notice']} style={{ color: token.colorError }}>
        {sprintf(lang.settings.check_ip_addresses, { category: lang.settings.groups.connection })}
      </div>
    ) : null;

  const footerNotice =
    applyFailed || ipReminder ? (
      <>
        {applyFailed && (
          <Alert
            className={styles['apply-error']}
            closable
            message={lang.settings.apply_failed}
            onClose={() => setApplyFailed(false)}
            role="alert"
            showIcon
            type="error"
          />
        )}
        {ipReminder}
      </>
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
          <Button
            disabled={hasWarnings}
            onClick={handleApply}
            onPointerCancel={handleApplyPointerCancel}
            onPointerDown={handleApplyPointerDown}
            type="primary"
          >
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
        onApplyPointerCancel={handleApplyPointerCancel}
        onApplyPointerDown={handleApplyPointerDown}
        onCancel={handleCancel}
        onContentKeyDown={handleContentKeyDown}
        onRequestClose={handleRequestClose}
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
      onCancel={handleRequestClose}
      open
      scrollableContent
      title={lang.topbar.menu.preferences}
      width={860}
      wrapClassName={styles['modal-wrap']}
    >
      <div className={styles.container} onKeyDown={handleContentKeyDown}>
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

/**
 * @param onClosed called after the dialog is removed, e.g. to return focus to the button that opened it
 * (the dialog is unmounted directly, so antd's own focus return does not run)
 * @param options.focusId a control to focus once it is scrolled into view; focusing it does not toggle it
 */
export const showSettingsModal = (
  initialCategory?: SettingCategory,
  scrollToId?: string,
  onClosed?: () => void,
  { focusId }: { focusId?: string } = {},
): void => {
  if (!isIdExist('settings-modal')) {
    addDialogComponent(
      'settings-modal',
      <SettingsModal
        initialCategory={initialCategory}
        onClose={() => {
          popDialogById('settings-modal');
          onClosed?.();
        }}
      />,
    );

    if (scrollToId || focusId) {
      // let the modal mount before scrolling the option into view; by then the key that opened
      // Preferences is released, so it cannot reach the focused control
      setTimeout(() => {
        if (scrollToId) {
          document.getElementById(scrollToId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
      }, 300);
    }
  }
};

/**
 * Opens Cutting & Paths with the Limit Cutting Speed switch focused (not toggled), from the warnings
 * about that limit
 */
export const showVectorSpeedConstraintSetting = (onClosed?: () => void): void =>
  showSettingsModal(SettingCategory.PATH, 'set-vector-speed-constraint-label', onClosed, {
    focusId: 'set-vector-speed-constraint',
  });

export default SettingsModal;

import React, { useState } from 'react';

import { Button } from 'antd';

import PathInput, { InputType } from '@core/app/widgets/PathInput';
import autoSaveHelper from '@core/helpers/auto-save-helper';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import fileSystem from '@core/implementations/fileSystem';
import type { AutoSaveConfig } from '@core/interfaces/AutoSaveConfig';

import { SettingFormItem, SettingSwitch, SettingUnitInput } from '../shared';

import styles from './AutoSave.module.scss';

interface Props {
  editingAutosaveConfig: AutoSaveConfig;
  setEditingAutosaveConfig: (config: AutoSaveConfig) => void;
  setWarnings: (warnings: Record<string, string>) => void;
  warnings: Record<string, string>;
}

function AutoSave({
  editingAutosaveConfig,
  setEditingAutosaveConfig,
  setWarnings,
  warnings,
}: Props): null | React.JSX.Element {
  const lang = useI18n();
  const [isOpeningFolder, setIsOpeningFolder] = useState(false);
  const [cannotOpenFolder, setCannotOpenFolder] = useState(false);

  if (isWeb()) return null;

  // Opens the applied folder, not an unapplied edit of the location field; never changes preferences
  const openCurrentFolder = async () => {
    setIsOpeningFolder(true);
    setCannotOpenFolder(false);

    try {
      const isOpened = await fileSystem.openFolder(autoSaveHelper.getConfig().directory);

      setCannotOpenFolder(!isOpened);
    } catch {
      setCannotOpenFolder(true);
    } finally {
      setIsOpeningFolder(false);
    }
  };

  const renderFormItems = (): React.ReactNode => {
    if (!editingAutosaveConfig.enabled) return null;

    return (
      <>
        <SettingFormItem
          id="auto-save-directory"
          label={lang.settings.autosave_path}
          warning={warnings.autosave_directory}
        >
          <PathInput
            buttonTitle={lang.general.choose_folder}
            data-id="location-input"
            defaultValue={editingAutosaveConfig.directory}
            error={Boolean(warnings.autosave_directory)}
            forceValidValue={false}
            getValue={(directory: string, isValid: boolean) => {
              if (!isValid) {
                warnings.autosave_directory = lang.settings.autosave_path_not_correct;
              } else {
                delete warnings.autosave_directory;
              }

              setEditingAutosaveConfig({ ...editingAutosaveConfig, directory });
              setWarnings(warnings);
            }}
            type={InputType.FOLDER}
          />
        </SettingFormItem>
        <SettingFormItem id="auto-save-interval" label={lang.settings.autosave_interval}>
          <SettingUnitInput
            fieldLabel={lang.settings.autosave_interval}
            id="save-every"
            max={60}
            min={1}
            onChange={(timeInterval) => setEditingAutosaveConfig({ ...editingAutosaveConfig, timeInterval })}
            precision={0}
            unit={lang.monitor.minute}
            value={editingAutosaveConfig.timeInterval}
          />
        </SettingFormItem>
        <SettingFormItem id="auto-save-maximum-count" label={lang.settings.autosave_number}>
          <SettingUnitInput
            fieldLabel={lang.settings.autosave_number}
            id="number-of-auto-save"
            max={10}
            min={1}
            onChange={(fileNumber) => setEditingAutosaveConfig({ ...editingAutosaveConfig, fileNumber })}
            precision={0}
            value={editingAutosaveConfig.fileNumber}
          />
        </SettingFormItem>
      </>
    );
  };

  return (
    <>
      <SettingSwitch
        checked={editingAutosaveConfig.enabled}
        id="set-auto-save"
        label={lang.settings.autosave_enabled}
        onChange={(enabled) => setEditingAutosaveConfig({ ...editingAutosaveConfig, enabled })}
      />
      <SettingFormItem id="open-auto-save-folder-label" label="">
        <div className={styles['open-folder']}>
          <Button id="open-auto-save-folder" loading={isOpeningFolder} onClick={openCurrentFolder}>
            {lang.autosave.open_current_folder}
          </Button>
          {cannotOpenFolder && (
            <div className={styles.error}>
              <img alt="" className={styles.icon} src="core-img/warning.svg" />
              <span role="alert">{lang.autosave.cannot_open_folder}</span>
            </div>
          )}
        </div>
      </SettingFormItem>
      {renderFormItems()}
    </>
  );
}

export default AutoSave;

import React, { memo, useRef } from 'react';

import { SaveOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import classNames from 'classnames';

import alertCaller from '@core/app/actions/alert-caller';
import dialogCaller from '@core/app/actions/dialog-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { printingModules } from '@core/app/constants/layer-module/layer-modules';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { getConfigKeys, writeData } from '@core/helpers/layer/layer-config-helper';
import { getAllPresets, savePreset } from '@core/helpers/presets/preset-helper';
import useI18n from '@core/helpers/useI18n';
import type { ConfigKey, Preset } from '@core/interfaces/ILayerConfig';

import styles from './SaveConfigButton.module.scss';

const SaveConfigButton = (): React.JSX.Element => {
  const lang = useI18n().beambox.right_panel.laser_panel;
  const { getState, rename } = useConfigPanelStore();
  const state = getState();
  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  const disabled = selectedLayers.length !== 1;
  const buttonRef = useRef<HTMLButtonElement>(null);
  // after the prompt has closed, so its own focus handling does not take it back
  const restoreFocus = () => setTimeout(() => buttonRef.current?.focus(), 0);

  /** @returns whether the preset was saved or the name was left empty, false when an error alert opened */
  const handleSave = (name: string): boolean => {
    if (!name) {
      return true;
    }

    const allConfigs = getAllPresets();

    if (allConfigs.find((config) => config.key === name || config.name === name)) {
      alertCaller.popUp({
        message: lang.existing_name,
        type: alertConstants.SHOW_POPUP_ERROR,
      });

      return false;
    }

    const { module } = state;
    const keys = getConfigKeys(module.value);
    const newConfig: Preset = { name };

    if (printingModules.has(module.value)) newConfig.module = module.value;

    keys.forEach((key: ConfigKey) => {
      newConfig[key] = state[key].value as never;
    });
    savePreset(newConfig);
    selectedLayers.forEach((layerName) => writeData(layerName, 'configName', name));
    rename(name);

    return true;
  };

  return (
    <Tooltip title={lang.dropdown.save} trigger={['hover', 'focus']}>
      <button
        aria-disabled={disabled}
        aria-label={lang.dropdown.save}
        className={classNames(styles.container, { [styles.disabled]: disabled })}
        onClick={() => {
          if (disabled) {
            return;
          }

          dialogCaller.promptDialog({
            caption: lang.dropdown.save,
            onCancel: restoreFocus,
            onYes: (name) => {
              // an error alert takes the focus itself
              if (handleSave(name?.trim() ?? '')) restoreFocus();
            },
          });
        }}
        ref={buttonRef}
        type="button"
      >
        <SaveOutlined aria-hidden />
      </button>
    </Tooltip>
  );
};

export default memo(SaveConfigButton);

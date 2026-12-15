import React, { memo } from 'react';

import { PlusOutlined } from '@ant-design/icons';

import { showAddPresetFromLayer } from '@core/app/components/dialogs/MaterialBrowser/editors';
import { showPresetsManagementPanel } from '@core/app/components/dialogs/PresetsManagementPanel/PresetsManagementPanel';
import ConfigPanelIcons from '@core/app/icons/config-panel/ConfigPanelIcons';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useIsMaterialBrowserActive } from '@core/helpers/materials/isMaterialBrowserActive';
import useI18n from '@core/helpers/useI18n';

import initState from './initState';
import styles from './ParameterTitle.module.scss';
import SaveConfigButton from './SaveConfigButton';

/** id of the title, which names the preset dropdown below it */
export const PRESET_TITLE_ID = 'laser-config-dropdown-title';

const ParameterTitle = (): React.JSX.Element => {
  const t = useI18n().beambox.right_panel.laser_panel;
  const tMaterial = useI18n().beambox.material_browser;
  const { configName, module } = useConfigPanelStore();
  const useMaterialBrowser = useIsMaterialBrowserActive();

  const handleOpenManageModal = () => {
    showPresetsManagementPanel({
      currentModule: module.value,
      initPreset: configName.value,
      onClose: initState,
    });
  };

  return (
    <div className={styles.container}>
      <div className={styles.title} id={PRESET_TITLE_ID}>
        {t.presets}
      </div>
      <div>
        {useMaterialBrowser ? (
          <button onClick={() => showAddPresetFromLayer()} title={tMaterial.add_from_layer.title} type="button">
            <PlusOutlined />
          </button>
        ) : (
          <>
            <SaveConfigButton />
            <button onClick={handleOpenManageModal} title={t.preset_management.title} type="button">
              <ConfigPanelIcons.Settings />
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default memo(ParameterTitle);

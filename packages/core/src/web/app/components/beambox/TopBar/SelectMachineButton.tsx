import React, { use, useCallback, useMemo } from 'react';

import { sprintf } from 'sprintf-js';

import previewModeController from '@core/app/actions/beambox/preview-mode-controller';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useIsMobile } from '@core/app/stores/screenStore';
import getDevice from '@core/helpers/device/get-device';
import useI18n from '@core/helpers/useI18n';

import styles from './SelectMachineButton.module.scss';

function SelectMachineButton(): React.JSX.Element {
  const isMobile = useIsMobile();
  const i18n = useI18n();
  const { selectedDevice } = use(CanvasContext);
  const text = useMemo(() => {
    if (isMobile) {
      return '';
    }

    if (selectedDevice) {
      return selectedDevice.name;
    }

    return i18n.topbar.select_machine;
  }, [isMobile, selectedDevice, i18n]);

  const handleClick = useCallback(async () => {
    const { device } = await getDevice(true);

    if (device && device.uuid !== selectedDevice?.uuid) {
      if (previewModeController.isPreviewMode) {
        previewModeController.end();
      } else if (getMouseMode() === 'pre_preview') {
        setMouseMode('select');
      }
    }
  }, [selectedDevice]);

  return (
    <button
      aria-label={selectedDevice?.name ?? i18n.topbar.select_machine}
      className={styles.button}
      onClick={handleClick}
      title={
        selectedDevice
          ? sprintf(i18n.topbar.current_machine_tooltip, selectedDevice.name)
          : i18n.topbar.select_machine_tooltip
      }
      type="button"
    >
      <TopBarIcons.SelectMachine />
      {!isMobile && (
        <span className={styles.text} data-testid="select-machine">
          {text}
        </span>
      )}
    </button>
  );
}

export default SelectMachineButton;

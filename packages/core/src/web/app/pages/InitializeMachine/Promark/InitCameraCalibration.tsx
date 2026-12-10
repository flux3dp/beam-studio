import React, { useCallback, useEffect, useMemo } from 'react';

import { popDialogById } from '@core/app/actions/dialog-controller';
import PromarkCalibration from '@core/app/components/dialogs/camera/PromarkCalibration';
import promarkDataStore from '@core/helpers/device/promark/promark-data-store';
import { getSerial } from '@core/helpers/device/promark/promark-info';
import deviceMaster from '@core/helpers/device-master';
import { checklistKeyOf } from '@core/helpers/machineChecklist/identity';
import { getTaskRevision, recordTaskResult, rememberMachine } from '@core/helpers/machineChecklist/progress';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import SetupGuide from '../Components/SetupGuide';
import SetupPageLayout from '../Components/SetupPageLayout';
import { useInitializeMachineStore } from '../store';
import { completeSetup } from '../utils/exitSetup';

import styles from './InitCameraCalibration.module.scss';

export default function InitCameraCalibration(): React.JSX.Element {
  const serial = useMemo(getSerial, []);
  const model = useMemo(() => deviceMaster.currentDevice?.info?.model ?? 'fpm1', []);
  const device = useMemo(() => ({ model, serial }) as IDeviceInfo, [model, serial]);
  const currentData = useMemo(() => promarkDataStore.get(serial, 'cameraParameters'), [serial]);

  // Clear the loading window opened by PromarkSettings to bridge the async hash navigation.
  useEffect(() => {
    popDialogById('loading-window');
  }, []);

  // what the machine checklist knew when calibration started: a decision made meanwhile wins
  const checklistRevision = useMemo(() => {
    const key = checklistKeyOf({ serial, uuid: '' });

    try {
      return key ? getTaskRevision(key, 'camera-basic') : 0;
    } catch {
      return 0;
    }
  }, [serial]);

  const onClose = useCallback(
    (completed?: boolean) => {
      if (completed) {
        // a positive result for this serial also ticks its checklist row; failing to save that never strands setup
        try {
          const key = checklistKeyOf({ serial, uuid: '' });
          const info = deviceMaster.currentDevice?.info;

          // name and model, so the list reads before the machine is next in reach
          if (info?.serial === serial) rememberMachine(info);

          if (key) recordTaskResult(key, 'camera-basic', checklistRevision, 'calibration-result');
        } catch (error) {
          console.error('Failed to record the setup calibration in the machine checklist', error);
        }

        completeSetup(useInitializeMachineStore.getState().wasFirstRun);
      } else {
        window.history.back();
      }
    },
    [serial, checklistRevision],
  );

  const renderWrapper: NonNullable<React.ComponentProps<typeof PromarkCalibration>['renderWrapper']> = useCallback(
    ({ buttons, content, media, title }, stepBack) => {
      const back = buttons.find(({ onClick }) => onClick === stepBack);

      return (
        <SetupPageLayout
          backLabel={back?.label}
          buttons={buttons.filter((button) => button !== back)}
          onBack={back?.onClick}
          step="promark"
        >
          <SetupGuide media={media && <div className={styles.mediaColumn}>{media}</div>} title={title}>
            {content}
          </SetupGuide>
        </SetupPageLayout>
      );
    },
    [],
  );

  return (
    <PromarkCalibration
      currentData={currentData}
      device={device}
      onBack={() => window.history.back()}
      onClose={onClose}
      renderWrapper={renderWrapper}
    />
  );
}

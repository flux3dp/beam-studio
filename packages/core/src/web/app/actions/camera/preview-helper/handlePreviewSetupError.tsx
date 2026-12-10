import React from 'react';

import { CameraOutlined, UploadOutlined } from '@ant-design/icons';

import alertCaller from '@core/app/actions/alert-caller';
import { showCalibrateCamera } from '@core/app/actions/dialog-controller';
import { backUpCalibrationData } from '@core/helpers/device/camera/backUpCalibrationData';
import { withErrorReportConsent } from '@core/helpers/error-report/consent';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import CalibrationDataMissingError from './CalibrationDataMissingError';

/** the raw diagnostic, collapsed under the friendly #803 message; nothing when there is none */
const renderTechnicalDetails = (raw: string | undefined): React.ReactNode => {
  if (!raw) return null;

  return (
    <details>
      <summary>{i18n.lang.message.camera.technical_details}</summary>
      <pre style={{ margin: 0, userSelect: 'text', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{raw}</pre>
    </details>
  );
};

const handlePreviewSetupError = (device: IDeviceInfo, error: unknown): void => {
  const { lang } = i18n;

  if (error instanceof CalibrationDataMissingError) {
    alertCaller.popUp({
      buttons: [
        {
          isLeft: true,
          label: lang.alert.cancel,
        },
        {
          icon: <UploadOutlined />,
          label: lang.topbar.menu.import_calibration_data,
          onClick: () => backUpCalibrationData(device, 'upload'),
        },
        {
          icon: <CameraOutlined />,
          label: lang.topbar.menu.calibrate_beambox_camera,
          onClick: () => showCalibrateCamera(device, { isAdvanced: true }),
          type: 'primary',
        },
      ],
      caption: lang.message.camera.calibration_data_missing,
      footerLayout: 'stack-below-600',
      message: lang.message.camera.calibration_data_missing_message,
    });
  } else if (error instanceof Error && error.message.startsWith('Camera WS')) {
    alertCaller.popUpError(
      withErrorReportConsent(
        { children: renderTechnicalDetails(error.message), message: lang.topbar.alerts.fail_to_connect_with_camera },
        { device, errorCode: '#803' },
      ),
    );
  } else {
    let errorMessage: string;

    if (error instanceof Error) {
      errorMessage = error.message;
    } else {
      try {
        errorMessage = JSON.stringify(error);
      } catch {
        errorMessage = String(error);
      }
    }

    alertCaller.popUpError(
      withErrorReportConsent(
        { children: renderTechnicalDetails(errorMessage), message: lang.topbar.alerts.fail_to_start_preview },
        { device, errorCode: '#803' },
      ),
    );
  }
};

export default handlePreviewSetupError;

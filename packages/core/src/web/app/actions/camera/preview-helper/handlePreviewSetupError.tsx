import React from 'react';

import { CameraOutlined, UploadOutlined } from '@ant-design/icons';

import alertCaller from '@core/app/actions/alert-caller';
import { showCalibrateCamera, showConnectionIssueGuide } from '@core/app/actions/dialog-controller';
import { CameraFrameError } from '@core/helpers/api/CameraFrameError';
import { cleanText } from '@core/helpers/bug-report/redact';
import { backUpCalibrationData } from '@core/helpers/device/camera/backUpCalibrationData';
import { hasCameraPanel } from '@core/helpers/device/camera/canOfferPanelTest';
import { withErrorReportConsent } from '@core/helpers/error-report/consent';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import CalibrationDataMissingError from './CalibrationDataMissingError';
import CameraCheck from './CameraCheck';

const cameraCodes = { closed: '#844', connect: '#803', invalid: '#845', timeout: 'CAMERA_TIMEOUT' } as const;

/** Keep technical details collapsed by default. */
const renderTechnicalDetails = (raw: string | undefined): React.ReactNode => {
  if (!raw) return null;

  return (
    <details>
      <summary>{i18n.lang.message.camera.technical_details}</summary>
      <pre style={{ margin: 0, userSelect: 'text', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{raw}</pre>
    </details>
  );
};

export const showCameraFailure = (device: IDeviceInfo, error: CameraFrameError): void => {
  const { lang } = i18n;
  const report = { ...error.report };
  const { reason } = report;
  const code = cameraCodes[reason];
  const message = (reason === 'timeout' ? '' : code + ' ') + lang.support.camera_check[reason];
  const raw = error.cause instanceof Error ? error.cause.message : undefined;
  const details = raw && !/data:image|blob:|[a-zA-Z0-9+/]{100}/i.test(raw) ? cleanText(raw).slice(0, 512) : undefined;
  const buttons = [
    ...(hasCameraPanel(device) && device.source === 'lan'
      ? [
          {
            isLeft: true,
            label: lang.connection_issue_guide.alert_link,
            onClick: () => showConnectionIssueGuide(device.model),
          },
        ]
      : []),
    { autoFocus: true, isDismiss: true, label: lang.alert.close },
  ];

  alertCaller.popUpError(
    withErrorReportConsent(
      {
        buttons,
        cameraProgress: { captured: report.captured, total: report.total },
        caption: lang.message.preview.camera_preview,
        children: (
          <CameraCheck
            details={details}
            device={device}
            onChange={(change) => Object.assign(report, change)}
            report={report}
          />
        ),
        compact: true,
        device,
        message,
        width: 520,
      },
      { camera: report, device, errorCode: code },
    ),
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
  } else if (error instanceof CameraFrameError) {
    showCameraFailure(device, error);
  } else if (error instanceof Error && error.message.startsWith('Camera WS')) {
    showCameraFailure(device, new CameraFrameError('connect', error));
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
        { children: renderTechnicalDetails(errorMessage), device, message: lang.topbar.alerts.fail_to_start_preview },
        { device, errorCode: cameraCodes.connect },
      ),
    );
  }
};

export default handlePreviewSetupError;

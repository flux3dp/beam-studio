import React, { useMemo } from 'react';

import classNames from 'classnames';
import { useSearchParams } from 'react-router';

import { promarkModels, type SupportUsbModels } from '@core/app/actions/beambox/constant';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import useI18n from '@core/helpers/useI18n';

import SetupPageLayout from './Components/SetupPageLayout';
import UsbConnectionImage from './Components/UsbConnectionImage';
import styles from './ConnectionPage.module.scss';
import { useSetupNavigate } from './flow/SetupFlowContext';
import { backToConnectionTypes } from './utils/navigation';
import { useSaveSetupProgress } from './utils/setupProgress';

type RenderInformation = {
  steps: string[];
  title: string;
};

export default function ConnectUsb(): React.JSX.Element {
  const { initialize: t } = useI18n();
  const navigate = useSetupNavigate();
  const [searchParams] = useSearchParams();
  const model = searchParams.get('model') as SupportUsbModels;

  useSaveSetupProgress(model, `#/initialize/connect/connect-usb?${new URLSearchParams({ model: model ?? '' })}`, 'usb');

  const renderInfo = useMemo(() => {
    const renderInformation: Partial<Record<SupportUsbModels, RenderInformation>> = {
      ado1: {
        steps: [
          t.connect_usb.turn_off_machine,
          t.connect_usb.tutorial1,
          t.connect_usb.turn_on_machine,
          t.connect_usb.wait_for_turning_on,
        ],
        title: 'Ador',
      },
      fhexa1: {
        steps: [t.connect_usb.tutorial1, t.connect_usb.tutorial2],
        title: 'HEXA',
      },
      fpm1: {
        steps: [t.connect_usb.tutorial1, t.connect_usb.connect_camera, t.connect_usb.tutorial2],
        title: 'Promark Series',
      },
    };

    return renderInformation[model] ?? { steps: renderInformation.ado1!.steps, title: getWorkarea(model).label };
  }, [model, t]);

  const handleNext = () => {
    const urlParams = new URLSearchParams({ model, usb: '1', via: 'usb' });
    const queryString = urlParams.toString();

    navigate(`#/initialize/connect/connect-machine-ip?${queryString}`);
  };

  return (
    <SetupPageLayout
      buttons={[{ label: t.next, onClick: handleNext, primary: true }]}
      hasPromarkStep={promarkModels.has(model)}
      onBack={() => backToConnectionTypes(model, navigate)}
      showExit
      step="connect"
    >
      <UsbConnectionImage />
      <div className={styles.text}>
        <h1 className={styles.title}>{t.connect_usb.title}</h1>
        <div className={classNames(styles.contents, styles.tutorial)}>
          <div className={styles.subtitle}>{renderInfo.title}</div>
          {renderInfo.steps.map((step, index) => (
            <div key={`usb-step-${index + 1}`}>
              {index + 1}. {step}
            </div>
          ))}
        </div>
      </div>
    </SetupPageLayout>
  );
}

import React, { useMemo } from 'react';

import { Collapse } from 'antd';
import { useSearchParams } from 'react-router';

import { adorModels, nxModels } from '@core/app/actions/beambox/constant';
import useI18n from '@core/helpers/useI18n';

import GuideSteps, { GuideAnswer } from './Components/GuideSteps';
import PanelImage, { adorNetworkHint, defaultNetworkHint, nxNetworkHint } from './Components/PanelImage';
import SetupGuide from './Components/SetupGuide';
import SetupPageLayout from './Components/SetupPageLayout';
import styles from './ConnectionPage.module.scss';
import { useSetupNavigate } from './flow/SetupFlowContext';
import { openCollapseWithSpace } from './utils/collapseKeys';
import { backToConnectionTypes } from './utils/navigation';
import { useSaveSetupProgress } from './utils/setupProgress';

const ConnectWiFi = (): React.JSX.Element => {
  const lang = useI18n().initialize;
  const navigate = useSetupNavigate();
  const [searchParams] = useSearchParams();
  const [model, isAdor, isNx] = useMemo(() => {
    const model = searchParams.get('model') ?? '';

    return [model, adorModels.has(model), nxModels.has(model)];
  }, [searchParams]);

  useSaveSetupProgress(model, `#/initialize/connect/connect-wi-fi?${new URLSearchParams({ model })}`, 'wifi');

  const imageSrc = useMemo(() => {
    if (isAdor) {
      return 'core-img/init-panel/ador-network.jpg';
    }

    if (isNx) {
      return 'core-img/init-panel/beambox-2-panel.png';
    }

    return 'img/init-panel/touch-panel-en.jpg';
  }, [isAdor, isNx]);

  const hint = useMemo(() => {
    if (isAdor) return adorNetworkHint;

    if (isNx) return nxNetworkHint;

    return defaultNetworkHint;
  }, [isAdor, isNx]);

  const handleNext = () => {
    const urlParams = new URLSearchParams({ model, via: 'wi-fi', wired: '0' });
    const queryString = urlParams.toString();

    navigate(`#/initialize/connect/connect-machine-ip?${queryString}`);
  };

  return (
    <SetupPageLayout
      buttons={[{ label: lang.next, onClick: handleNext, primary: true }]}
      onBack={() => backToConnectionTypes(model, navigate)}
      showExit
      step="connect"
    >
      <SetupGuide media={<PanelImage hint={hint} landscape={isAdor} src={imageSrc} />} title={lang.connect_wifi.title}>
        <GuideSteps
          steps={[
            isAdor ? lang.connect_wifi.tutorial1_ador : lang.connect_wifi.tutorial1,
            lang.connect_wifi.tutorial2,
            lang.connect_wifi.tutorial3,
          ]}
        />
        <div className={styles.troubleshooting}>{lang.troubleshooting}</div>
        <div onKeyDown={openCollapseWithSpace}>
          <Collapse
            accordion
            items={[
              {
                children: <GuideAnswer contactSupport text={lang.connect_wifi.what_if_1_content} />,
                key: '1',
                label: lang.connect_wifi.what_if_1,
              },
              {
                children: (
                  <GuideAnswer
                    contactSupport
                    text={isAdor ? lang.connect_wifi.what_if_2_content_ador : lang.connect_wifi.what_if_2_content}
                  />
                ),
                key: '2',
                label: lang.connect_wifi.what_if_2,
              },
            ]}
          />
        </div>
      </SetupGuide>
    </SetupPageLayout>
  );
};

export default ConnectWiFi;

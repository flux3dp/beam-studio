import React, { useMemo } from 'react';

import { Collapse } from 'antd';
import classNames from 'classnames';
import { useSearchParams } from 'react-router';

import { adorModels, nxModels } from '@core/app/actions/beambox/constant';
import useI18n from '@core/helpers/useI18n';

import PanelImage, { adorNetworkHint, defaultNetworkHint, nxNetworkHint } from './Components/PanelImage';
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
      <PanelImage hint={hint} landscape={isAdor} src={imageSrc} />
      <div className={classNames(styles.text, { [styles.ador]: isAdor })}>
        <h1 className={styles.title}>{lang.connect_wifi.title}</h1>
        <div className={classNames(styles.contents, styles.tutorial)}>
          <div>{isAdor ? lang.connect_wifi.tutorial1_ador : lang.connect_wifi.tutorial1}</div>
          <div>{lang.connect_wifi.tutorial2}</div>
          <div>{lang.connect_wifi.tutorial3}</div>
        </div>
        <div className={styles.troubleshooting}>{lang.troubleshooting}</div>
        <div onKeyDown={openCollapseWithSpace}>
          <Collapse
            accordion
            items={[
              {
                children: (
                  <div className={classNames(styles.contents, styles.collapse)}>
                    {lang.connect_wifi.what_if_1_content}
                  </div>
                ),
                key: '1',
                label: lang.connect_wifi.what_if_1,
              },
              {
                children: (
                  <div className={classNames(styles.contents, styles.collapse)}>
                    {/* Ador's Wi-Fi is built in: there is no dongle to check */}
                    {isAdor ? lang.connect_wifi.what_if_2_content_ador : lang.connect_wifi.what_if_2_content}
                  </div>
                ),
                key: '2',
                label: lang.connect_wifi.what_if_2,
              },
            ]}
          />
        </div>
      </div>
    </SetupPageLayout>
  );
};

export default ConnectWiFi;

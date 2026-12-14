import React, { useMemo } from 'react';

import { Collapse } from 'antd';

import { getOS } from '@core/helpers/getOS';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import EthernetImage from './Components/EthernetImage';
import GuideSteps from './Components/GuideSteps';
import SetupGuide from './Components/SetupGuide';
import SetupPageLayout from './Components/SetupPageLayout';
import WiredPortHint from './Components/WiredPortHint';
import styles from './ConnectionPage.module.scss';
import { getSetupQuery, useEditorSetupFlow, useSetupNavigate } from './flow/SetupFlowContext';
import { openCollapseWithSpace } from './utils/collapseKeys';
import { backToConnectionTypes } from './utils/navigation';
import { useSaveSetupProgress } from './utils/setupProgress';

const ConnectEthernet = (): React.JSX.Element => {
  const lang = useI18n().initialize;
  const editorFlow = useEditorSetupFlow();
  const navigate = useSetupNavigate();

  const { model } = useMemo(() => ({ model: getSetupQuery(editorFlow).get('model')! }), [editorFlow]);

  useSaveSetupProgress(
    model,
    `#/initialize/connect/connect-ethernet?${new URLSearchParams({ model: model ?? '' })}`,
    'ether2ether',
  );

  const guideHref =
    getOS() === 'MacOS' ? lang.connect_ethernet.tutorial2_a_href_mac : lang.connect_ethernet.tutorial2_a_href_win;

  const handleNext = () => {
    const urlParams = new URLSearchParams({ model, via: 'ethernet', wired: '1' });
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
      <SetupGuide media={<EthernetImage />} title={lang.connect_ethernet.title}>
        <WiredPortHint className={styles.subtitle} model={model} />
        <GuideSteps
          steps={[lang.connect_ethernet.tutorial1, lang.connect_ethernet.tutorial2_1]}
          suffix={
            <>
              <a
                className={styles.link}
                href={guideHref}
                onClick={(e) => {
                  e.preventDefault();
                  browser.open(guideHref);
                }}
              >
                {lang.connect_ethernet.tutorial2_a_text}
              </a>
              {lang.connect_ethernet.tutorial2_2}
            </>
          }
        />
        <div className={styles.troubleshooting}>{lang.troubleshooting}</div>
        <div onKeyDown={openCollapseWithSpace}>
          <Collapse
            accordion
            items={[
              {
                children: (
                  <div className={styles.collapse}>
                    <p>{lang.connect_ethernet.ip_blank_help}</p>
                    <p>{lang.connect_ethernet.ip_link_local_help}</p>
                  </div>
                ),
                key: '1',
                label: lang.connect_ethernet.ip_question,
              },
            ]}
          />
        </div>
      </SetupGuide>
    </SetupPageLayout>
  );
};

export default ConnectEthernet;

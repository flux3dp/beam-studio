import React, { useMemo } from 'react';

import { GlobalOutlined } from '@ant-design/icons';
import { Select } from 'antd';
import { sprintf } from 'sprintf-js';

import { getWorkarea } from '@core/app/constants/workarea-constants';
import { supportedLangs } from '@core/app/lang';
import { useInitializeMachineStore } from '@core/app/pages/InitializeMachine/store';
import { decodeWorkareaAnnotation } from '@core/helpers/device/workarea-annotation';
import { hashMap } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import useI18n from '@core/helpers/useI18n';

import styles from './Home.module.scss';
import SetupPageLayout from './InitializeMachine/Components/SetupPageLayout';
import { beamGoModelItem, laserModelItems, promarkModelItems } from './InitializeMachine/modelItems';
import { exitSetup } from './InitializeMachine/utils/exitSetup';
import { clearSetupProgress, getSetupProgress } from './InitializeMachine/utils/setupProgress';

const languageOptions = Object.entries(supportedLangs).map(([value, label]) => ({ label, value }));
const modelItems = [...laserModelItems, beamGoModelItem, ...promarkModelItems];

/** First screen of first run: says what is about to happen, and lets the detected language be changed. */
const Home = (): React.JSX.Element => {
  const t = useI18n().initialize;

  // An interrupted first-run setup is offered to be continued where it was left
  const progress = useMemo(() => getSetupProgress(), []);
  const resumeDetails = useMemo(() => {
    if (!progress) return '';

    const { workarea } = decodeWorkareaAnnotation(progress.model);
    // The label of the card that was picked, e.g. "Promark (Safe+)"
    const model = modelItems.find((item) => item.model === progress.model)?.label ?? getWorkarea(workarea).label;

    if (!progress.connection) return model;

    return sprintf(t.welcome.resume_details, { connection: t.connection_types[progress.connection], model });
  }, [progress, t]);

  const startSetup = () => {
    window.location.hash = hashMap.machineSetup;
  };

  const continueSetup = () => {
    if (!progress) return;

    // Setup URLs only carry the base model: put back the variant (Promark Safe+) picked before
    const { annotation } = decodeWorkareaAnnotation(progress.model);

    if (Object.keys(annotation).length > 0) useInitializeMachineStore.getState().set('modelAnnotation', annotation);

    window.location.hash = progress.route;
  };

  const startOver = () => {
    clearSetupProgress();
    window.location.hash = hashMap.machineSetup;
  };

  return (
    <SetupPageLayout>
      <div className={styles.home} id="setup-welcome">
        <span aria-hidden className={styles.logo}>
          <img alt="" draggable={false} src="core-img/beam-studio-logo.svg" />
        </span>
        <h1 className={styles.title}>{t.setting_completed.great}</h1>
        {progress ? (
          <>
            <p className={styles.subtitle} id="setup-resume-details">
              {resumeDetails}
            </p>
            <button
              aria-describedby="setup-resume-details"
              className={styles.primary}
              id="setup-continue"
              onClick={continueSetup}
              type="button"
            >
              {t.welcome.continue_setup}
            </button>
            <button className={styles.secondary} id="setup-start-over" onClick={startOver} type="button">
              {t.welcome.start_over}
            </button>
          </>
        ) : (
          <>
            <p className={styles.subtitle}>{t.welcome.subtitle}</p>
            <button className={styles.primary} id="setup-start" onClick={startSetup} type="button">
              {t.welcome.get_started}
            </button>
          </>
        )}
        <button className={styles.secondary} id="setup-explore" onClick={exitSetup} type="button">
          {t.welcome.explore_without_machine}
        </button>
        <div className={styles.language}>
          <GlobalOutlined aria-hidden className={styles['language-icon']} />
          <label className={styles['language-label']} htmlFor="select-lang">
            {t.welcome.language}
          </label>
          <Select
            className={styles.select}
            id="select-lang"
            onChange={(value) => i18n.setActiveLang(value)}
            options={languageOptions}
            value={i18n.getActiveLang()}
            // The list is short: rendering all of it keeps type-to-find and screen readers working on every entry
            virtual={false}
          />
        </div>
      </div>
    </SetupPageLayout>
  );
};

export default Home;

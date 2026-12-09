import React from 'react';

import { GlobalOutlined } from '@ant-design/icons';

import { supportedLangs } from '@core/app/lang';
import { hashMap } from '@core/helpers/hashHelper';
import i18n from '@core/helpers/i18n';
import useI18n from '@core/helpers/useI18n';

import styles from './Home.module.scss';
import SetupPageLayout from './InitializeMachine/Components/SetupPageLayout';
import { exitSetup } from './InitializeMachine/utils/exitSetup';

const languageOptions = Object.entries(supportedLangs);

/** First screen of first run: says what is about to happen, and lets the detected language be changed. */
const Home = (): React.JSX.Element => {
  const t = useI18n().initialize;

  const startSetup = () => {
    window.location.hash = hashMap.machineSetup;
  };

  return (
    <SetupPageLayout>
      <div className={styles.home} id="setup-welcome">
        <span aria-hidden className={styles.logo}>
          <img alt="" draggable={false} src="core-img/beam-studio-logo.svg" />
        </span>
        <h1 className={styles.title}>{t.setting_completed.great}</h1>
        <p className={styles.subtitle}>{t.welcome.subtitle}</p>
        <button className={styles.primary} id="setup-start" onClick={startSetup} type="button">
          {t.welcome.get_started}
        </button>
        <button className={styles.secondary} id="setup-explore" onClick={exitSetup} type="button">
          {t.welcome.explore_without_machine}
        </button>
        <label className={styles.language}>
          <GlobalOutlined aria-hidden />
          <span className={styles['language-label']}>{t.welcome.language}</span>
          <select
            className={styles.select}
            id="select-lang"
            onChange={(e) => i18n.setActiveLang(e.currentTarget.value)}
            value={i18n.getActiveLang()}
          >
            {languageOptions.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </SetupPageLayout>
  );
};

export default Home;

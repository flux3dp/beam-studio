import React from 'react';

import { AppstoreOutlined } from '@ant-design/icons';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import useI18n from '@core/helpers/useI18n';

import styles from './ProjectTemplates.module.scss';
import TemplateBrowser from './TemplateBrowser';

/** Welcome > Templates: the catalog for the preferred model; a project opens in the editor */
const WelcomeTemplates = (): React.JSX.Element => {
  const t = useI18n().project_templates;
  const model = useGlobalPreferenceStore((state) => state.model);

  return (
    <div className={styles.welcome}>
      <h2 className={styles['welcome-title']}>
        <AppstoreOutlined aria-hidden /> {t.templates}
      </h2>
      <TemplateBrowser context="welcome" homeModel={model} key={model} />
    </div>
  );
};

export default WelcomeTemplates;

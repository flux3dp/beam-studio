import React from 'react';

import { AppstoreOutlined } from '@ant-design/icons';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import useI18n from '@core/helpers/useI18n';

import styles from './ProjectTemplates.module.scss';
import TemplateBrowser from './TemplateBrowser';

interface WelcomeTemplatesProps {
  /** A project picked elsewhere on the welcome page (Recent Files), shown in detail first */
  initialKey?: string;
  /** Back from that project: return to where it was picked instead of the list */
  onLeaveInitial?: () => void;
}

/** Welcome > Templates: the catalog for the preferred model; a project opens in the editor */
const WelcomeTemplates = ({ initialKey, onLeaveInitial }: WelcomeTemplatesProps): React.JSX.Element => {
  const t = useI18n().project_templates;
  const model = useGlobalPreferenceStore((state) => state.model);

  return (
    <div className={styles.welcome}>
      <h2 className={styles['welcome-title']}>
        <AppstoreOutlined aria-hidden /> {t.templates}
      </h2>
      <TemplateBrowser
        context="welcome"
        homeModel={model}
        initialKey={initialKey}
        key={`${model}-${initialKey ?? ''}`}
        onLeaveInitial={onLeaveInitial}
      />
    </div>
  );
};

export default WelcomeTemplates;

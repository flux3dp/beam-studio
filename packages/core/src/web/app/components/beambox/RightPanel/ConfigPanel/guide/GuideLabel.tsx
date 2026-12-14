import React from 'react';

import { sprintf } from 'sprintf-js';

import SettingHelp from '@core/app/components/settings/shared/components/SettingHelp';
import useI18n from '@core/helpers/useI18n';

import { GuideDiagram, GuideIcon } from './Artwork';
import { getGuideText } from './getGuideText';
import styles from './GuideLabel.module.scss';
import type { GuideTopic } from './topics';

interface GuideLabelProps {
  children?: React.ReactNode;
  description?: string;
  htmlFor?: string;
  title: string;
  topic: GuideTopic;
}

/** Keep the help button outside the control label so pinning a diagram never toggles the setting. */
const GuideLabel = ({ children, description, htmlFor, title, topic }: GuideLabelProps) => {
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;

  return (
    <SettingHelp
      ariaLabel={sprintf(t.parameter_help, title)}
      illustration={<GuideDiagram topic={topic} />}
      inBody
      label={title}
      tooltip={description ?? getGuideText(lang)[topic]}
    >
      <GuideIcon topic={topic} />
      <span className={styles.name}>
        {htmlFor ? <label htmlFor={htmlFor}>{title}</label> : title}
        {children}
      </span>
    </SettingHelp>
  );
};

export default GuideLabel;

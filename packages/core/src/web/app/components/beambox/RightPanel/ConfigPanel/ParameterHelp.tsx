import type { ReactNode } from 'react';
import React from 'react';

import { sprintf } from 'sprintf-js';

import SettingHelp from '@core/app/components/settings/shared/components/SettingHelp';
import useI18n from '@core/helpers/useI18n';

import styles from './Block.module.scss';

interface ParameterHelpProps {
  description: string;
  /** the translated parameter title */
  title: string;
}

/**
 * The ? help button right after a parameter title, in the right panel and the Object-panel modal.
 * It is the Preferences help button (hover or focus shows the text, click, Enter or Space pins it,
 * Escape or leaving closes it), rendered in document.body so the narrow scrolling panel does not
 * clip it.
 */
const ParameterHelp = ({ description, title }: ParameterHelpProps): React.JSX.Element => {
  const t = useI18n().beambox.right_panel.laser_panel;

  return <SettingHelp ariaLabel={sprintf(t.parameter_help, title)} inBody label={title} tooltip={description} />;
};

interface ParameterDescriptionProps {
  children: ReactNode;
  /** referenced by the control's aria-describedby */
  id: string;
}

/** The same help text inside an editor that is already open on mobile: no button, no Tab stop. */
export const ParameterDescription = ({ children, id }: ParameterDescriptionProps): React.JSX.Element => (
  <div className={styles.description} id={id}>
    {children}
  </div>
);

export default ParameterHelp;

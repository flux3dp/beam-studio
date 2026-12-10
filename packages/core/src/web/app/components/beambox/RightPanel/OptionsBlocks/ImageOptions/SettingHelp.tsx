import React, { useState } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Popover } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import styles from './ImageOptions.module.scss';

interface SettingHelpProps {
  description: string;
  /** id of an always-present, visually hidden copy of the description, for aria-describedby on the control */
  descriptionId: string;
  isMobile?: boolean;
  label: string;
}

/**
 * Help (?) button for an image option. Hover or focus shows the description; click, Enter or Space pins it
 * open or closes it; Escape or leaving focus closes it. Events never reach the surrounding item, so the
 * help never toggles the setting it explains.
 */
const SettingHelp = ({ description, descriptionId, isMobile = false, label }: SettingHelpProps): React.JSX.Element => {
  const lang = useI18n().beambox.right_panel.object_panel.option_panel;
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);

  const close = () => {
    setOpen(false);
    setPinned(false);
  };

  const toggle = () => {
    if (pinned) {
      close();
    } else {
      setOpen(true);
      setPinned(true);
    }
  };

  return (
    <>
      <Popover
        content={
          <div className={styles['help-text']} onClick={(e) => e.stopPropagation()}>
            {description}
          </div>
        }
        open={open}
        trigger={[]}
      >
        <span
          aria-expanded={open}
          aria-label={sprintf(lang.setting_help, label)}
          className={classNames(styles['help-button'], { [styles.mobile]: isMobile })}
          onBlur={close}
          onClick={(e) => {
            e.stopPropagation();
            toggle();
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              toggle();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              close();
            }
          }}
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => {
            if (!pinned) setOpen(false);
          }}
          role="button"
          tabIndex={0}
        >
          <QuestionCircleOutlined className={styles.icon} />
        </span>
      </Popover>
      <span className={styles['visually-hidden']} id={descriptionId}>
        {description}
      </span>
    </>
  );
};

export default SettingHelp;

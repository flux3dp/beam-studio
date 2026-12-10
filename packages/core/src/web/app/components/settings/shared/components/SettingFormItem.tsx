import React from 'react';

import { theme } from 'antd';
import classNames from 'classnames';

import { useIsMobile } from '@core/app/stores/screenStore';

import styles from './SettingFormItem.module.scss';
import SettingHelp from './SettingHelp';
import { getSettingDescriptionId, getSettingLabelId } from './settingIds';

type Props = {
  children: React.ReactNode;
  /** One line shown under the label, always visible */
  description?: string;
  id?: string;
  label: string;
  /** On mobile, put the control under the label even without a description (select rows) */
  stackOnMobile?: boolean;
  tooltip?: string;
  url?: string;
  warning?: string;
};

function SettingFormItem({
  children,
  description,
  id,
  label,
  stackOnMobile = false,
  tooltip,
  url,
  warning,
}: Props): React.JSX.Element {
  const isMobile = useIsMobile();
  const { token } = theme.useToken();
  const isStacked = isMobile && (Boolean(description) || stackOnMobile);

  return (
    <div className={classNames(styles['setting-row'], { [styles.stacked]: isStacked })} id={id}>
      <div className={styles['label-group']}>
        <div className={styles['label-container']}>
          <span className={styles.label} id={id ? getSettingLabelId(id) : undefined}>
            {label}
          </span>
          <SettingHelp label={label} tooltip={tooltip} url={url} />
        </div>
        {description && (
          <div
            className={styles.description}
            id={id ? getSettingDescriptionId(id) : undefined}
            style={{ color: token.colorTextSecondary }}
          >
            {description}
          </div>
        )}
      </div>
      <div className={styles['control-container']}>
        {children}
        {warning && <img alt="warning" className={styles.warning} src="core-img/warning.svg" title={warning} />}
      </div>
    </div>
  );
}

export default SettingFormItem;

import React from 'react';

import { InfoCircleOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { theme, Tooltip } from 'antd';
import classNames from 'classnames';

import { useIsMobile } from '@core/app/stores/screenStore';
import browser from '@core/implementations/browser';

import styles from './SettingFormItem.module.scss';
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

  const renderInfo = (): React.ReactNode => {
    if (url) {
      return <InfoCircleOutlined className={classNames(styles.icon, styles.link)} onClick={() => browser.open(url)} />;
    }

    if (tooltip) {
      return (
        <Tooltip title={tooltip}>
          <QuestionCircleOutlined className={styles.icon} />
        </Tooltip>
      );
    }

    return null;
  };

  return (
    <div className={classNames(styles['setting-row'], { [styles.stacked]: isStacked })} id={id}>
      <div className={styles['label-group']}>
        <div className={styles['label-container']}>
          <span className={styles.label} id={id ? getSettingLabelId(id) : undefined}>
            {label}
          </span>
          {renderInfo()}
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

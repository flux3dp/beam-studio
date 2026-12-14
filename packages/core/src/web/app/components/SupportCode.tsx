import React from 'react';

import { theme } from 'antd';

import styles from './SupportCode.module.scss';

interface SupportCodeProps {
  code: number;
  compact?: boolean;
  title?: string;
}

const SupportCode = ({ code, compact, title }: SupportCodeProps): React.JSX.Element => {
  const { token } = theme.useToken();

  return (
    <strong className={compact ? styles.compact : styles.code} style={{ color: token.colorTextHeading }} title={title}>
      #{code}
    </strong>
  );
};

export default SupportCode;

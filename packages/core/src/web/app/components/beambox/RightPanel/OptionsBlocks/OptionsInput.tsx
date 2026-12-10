import React from 'react';

import type { ThemeConfig } from 'antd';
import { ConfigProvider } from 'antd';
import classNames from 'classnames';

import type { UnitInputProps } from '@core/app/widgets/UnitInput';
import UnitInput from '@core/app/widgets/UnitInput';

import styles from './OptionsInput.module.scss';

interface OptionsInputProps extends UnitInputProps {
  width?: number;
}

const OptionsInput = (props: OptionsInputProps): React.ReactNode => {
  const { className: propClassName, theme: propTheme, width = 40, ...inputProps } = props;
  const theme: ThemeConfig = {
    components: {
      InputNumber: {
        activeShadow: 'none',
        controlWidth: 0,
      },
    },
    token: {
      colorBgContainer: 'transparent',
      colorBgContainerDisabled: 'transparent',
      controlPaddingHorizontal: 6,
      fontSize: 12,
      lineWidth: 0,
    },
    ...propTheme,
  };

  return (
    <ConfigProvider theme={theme}>
      <div style={{ width }}>
        <UnitInput
          className={classNames(styles.input, propClassName)}
          containerClassName={styles.field}
          controls={false}
          underline
          {...inputProps}
        />
      </div>
    </ConfigProvider>
  );
};

export default OptionsInput;

import React, { memo } from 'react';

import type { ButtonProps, ThemeConfig } from 'antd';
import { Button, ConfigProvider } from 'antd';
import classNames from 'classnames';

import styles from './ThemedButton.module.scss';

export type ThemedButtonTheme = 'black' | 'outline' | 'white' | 'yellow';

export interface ThemedButtonProps extends ButtonProps {
  theme: ThemedButtonTheme;
  /** Replaces this module's class for the theme, for a wrapper that styles its themes itself (welcome/ThemedButton). */
  themeClassName?: string;
}

const themes: { [key in ThemedButtonTheme]: ThemeConfig } = {
  black: {
    token: { colorPrimary: '#333333' },
  },
  // Secondary action: white with a dark outline, so the one yellow button on a page stays the main action
  outline: {
    components: {
      Button: {
        defaultBorderColor: '#333333',
        defaultColor: '#333333',
        defaultHoverBg: '#f5f5f5',
        defaultHoverBorderColor: '#000000',
        defaultHoverColor: '#000000',
      },
    },
  },
  white: {
    token: { colorPrimary: '#cecece', colorPrimaryHover: '#ffffff' },
  },
  yellow: {
    token: { colorPrimary: '#f8d464', colorPrimaryHover: '#ffc109', colorTextLightSolid: '#000' },
  },
};

const ThemedButton = ({ className, theme, themeClassName, ...props }: ThemedButtonProps) => {
  return (
    <ConfigProvider theme={themes[theme]}>
      <Button className={classNames(className, themeClassName ?? styles[theme])} {...props} />
    </ConfigProvider>
  );
};

export default memo(ThemedButton);

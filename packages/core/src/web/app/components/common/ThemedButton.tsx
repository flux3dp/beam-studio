import React, { memo } from 'react';

import type { ButtonProps, ThemeConfig } from 'antd';
import { Button, ConfigProvider } from 'antd';
import classNames from 'classnames';

import { getCompatColor } from '@core/helpers/designTokens';

import styles from './ThemedButton.module.scss';

export type ThemedButtonTheme = 'black' | 'outline' | 'white' | 'yellow';

export interface ThemedButtonProps extends ButtonProps {
  theme: ThemedButtonTheme;
  /** Replaces this module's class for the theme, for a wrapper that styles its themes itself (welcome/ThemedButton). */
  themeClassName?: string;
}

const themes: { [key in ThemedButtonTheme]: ThemeConfig } = {
  black: {
    components: {
      Button: {
        colorPrimary: '#333333',
        colorPrimaryActive: '#0d0d0d',
        colorPrimaryHover: '#404040',
        primaryColor: '#ffffff',
      },
    },
  },
  // Secondary action: white with a dark outline, so the one yellow button on a page stays the main action
  outline: {
    components: {
      Button: {
        defaultActiveBg: getCompatColor('neutral-button-pressed-bg'),
        defaultActiveBorderColor: '#000000',
        defaultActiveColor: '#000000',
        defaultBg: '#ffffff',
        defaultBorderColor: '#333333',
        defaultColor: '#333333',
        defaultHoverBg: '#f5f5f5',
        defaultHoverBorderColor: '#000000',
        defaultHoverColor: '#000000',
      },
    },
  },
  white: {
    components: {
      Button: {
        colorPrimary: '#cecece',
        colorPrimaryActive: '#a8a8a8',
        colorPrimaryHover: '#ffffff',
        primaryColor: '#1e1e1e',
      },
    },
  },
  yellow: {
    components: {
      Button: {
        colorPrimary: '#f8d464',
        colorPrimaryActive: '#d1ab49',
        colorPrimaryHover: '#ffc109',
        primaryColor: '#000000',
      },
    },
  },
};

const ThemedButton = ({ className, theme, themeClassName, ...props }: ThemedButtonProps) => {
  return (
    <ConfigProvider theme={themes[theme]}>
      <Button
        className={classNames(className, themeClassName ?? styles[theme])}
        data-brand-theme={props.ghost || props.variant === 'outlined' ? theme : undefined}
        {...props}
      />
    </ConfigProvider>
  );
};

export default memo(ThemedButton);

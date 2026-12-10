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

// Under the pointer every theme gets lighter (it lifts); only the pressed state is deeper than rest.
const themes: { [key in ThemedButtonTheme]: ThemeConfig } = {
  black: {
    components: {
      Button: {
        colorPrimary: '#333333',
        colorPrimaryActive: '#1f1f1f',
        colorPrimaryHover: '#474747',
        primaryColor: '#ffffff',
        primaryShadow: '0 2px 0 rgba(0, 0, 0, 0.06)',
      },
    },
  },
  // Secondary action: white with a dark outline, so the one yellow button on a page stays the main action
  outline: {
    components: {
      Button: {
        defaultActiveBg: getCompatColor('neutral-button-pressed-bg'),
        defaultActiveBorderColor: '#1f1f1f',
        defaultActiveColor: '#1f1f1f',
        defaultBg: '#ffffff',
        defaultBorderColor: '#333333',
        defaultColor: '#333333',
        defaultHoverBg: '#f7f7f7',
        defaultHoverBorderColor: '#333333',
        defaultHoverColor: '#333333',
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
        colorPrimaryActive: '#f2c744',
        colorPrimaryHover: '#fbdf85',
        primaryColor: '#000000',
        // a warm edge under the button instead of the theme's blue one
        primaryShadow: '0 2px 0 rgba(138, 104, 0, 0.12)',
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

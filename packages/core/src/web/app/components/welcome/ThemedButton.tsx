import React, { memo } from 'react';

import type { ThemedButtonProps } from '@core/app/components/common/ThemedButton';
import CommonThemedButton from '@core/app/components/common/ThemedButton';

import styles from './ThemedButton.module.scss';

type Props = Omit<ThemedButtonProps, 'themeClassName' | 'type'>;

/** The welcome page's buttons: the type follows the theme, and they get the welcome focus ring. */
const ThemedButton = ({ theme, ...props }: Props) => (
  <CommonThemedButton
    {...props}
    theme={theme}
    themeClassName={styles[theme]}
    type={theme === 'outline' ? 'default' : 'primary'}
  />
);

export default memo(ThemedButton);

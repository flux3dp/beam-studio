import React from 'react';

import classNames from 'classnames';

import LeftPanelIcons from '@core/app/icons/left-panel/LeftPanelIcons';

import styles from './BeamyAvatar.module.scss';

interface BeamyAvatarProps {
  size?: 'large' | 'small';
}

/** Beamy's face on a soft blue disc; decorative, the speaker is named in text */
const BeamyAvatar = ({ size = 'small' }: BeamyAvatarProps): React.JSX.Element => (
  <span aria-hidden className={classNames(styles.avatar, styles[size])}>
    <LeftPanelIcons.Beamy />
  </span>
);

export default BeamyAvatar;

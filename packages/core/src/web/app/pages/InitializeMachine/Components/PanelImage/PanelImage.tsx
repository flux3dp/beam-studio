import React from 'react';

import classNames from 'classnames';

import type { HintConfig } from './hintConfigs';
import styles from './PanelImage.module.scss';

interface PanelImageProps {
  hint?: HintConfig;
  landscape?: boolean;
  src: string;
}

const PanelImage = ({ hint, landscape, src }: PanelImageProps): React.JSX.Element => {
  const { animated, ...position } = hint ?? {};

  return (
    <div className={classNames(styles.image, { [styles.landscape]: landscape })}>
      {hint && <div className={classNames(styles.hint, { [styles.animated]: animated })} style={position} />}
      <img draggable="false" src={src} />
    </div>
  );
};

export default PanelImage;

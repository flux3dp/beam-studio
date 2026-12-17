import React from 'react';

import styles from './LayerPosition.module.scss';

const LayerPosition = ({ position }: { position: null | number }): React.JSX.Element => (
  <span className={styles.position}>{position ?? '–'}</span>
);

export default LayerPosition;

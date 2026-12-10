import React from 'react';

import classNames from 'classnames';

import styles from './Element.module.scss';

/**
 * The star of a tile while choosing favorites: filled when kept, outlined when not, so the state
 * does not rest on colour alone. The tile's aria-pressed carries it for assistive technology.
 */
const FavoriteMark = ({ checked }: { checked: boolean }): React.JSX.Element => (
  <span aria-hidden className={classNames(styles['favorite-mark'], { [styles.checked]: checked })}>
    {checked ? '★' : '☆'}
  </span>
);

export default FavoriteMark;

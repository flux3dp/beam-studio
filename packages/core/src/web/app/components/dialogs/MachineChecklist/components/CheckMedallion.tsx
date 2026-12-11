import React from 'react';

import classNames from 'classnames';

import MachineChecklistIcons from '@core/app/icons/machine-checklist/MachineChecklistIcons';

import styles from './CheckMedallion.module.scss';

interface CheckMedallionProps {
  /**
   * Fade and scale in once (180 ms) as it appears: only for a completion the user just saved here,
   * never on first render, a change from another tab or a return to a saved list
   */
  settle?: boolean;
}

/** The large check of a saved Done: the ring and check on a mint medallion. The word Done says it in text. */
const CheckMedallion = ({ settle = false }: CheckMedallionProps): React.JSX.Element => (
  <span aria-hidden className={classNames(styles.medallion, { [styles.settle]: settle })} data-testid="check-medallion">
    <MachineChecklistIcons.CheckBadge focusable="false" />
  </span>
);

export default CheckMedallion;

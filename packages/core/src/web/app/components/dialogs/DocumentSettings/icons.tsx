import React from 'react';

import classNames from 'classnames';

import type { Feature } from './featureIcons';
import { featureIcons } from './featureIcons';
import styles from './index.module.scss';

interface FeatureIconProps {
  /** Turns the icon the switch's blue while its feature is on */
  active?: boolean;
  className?: string;
  feature: Feature;
}

export const FeatureIcon = ({ active = false, className, feature }: FeatureIconProps): React.JSX.Element => {
  const Icon = featureIcons[feature];

  return (
    <span
      aria-hidden
      className={classNames(styles['feature-icon'], { [styles.active]: active }, className)}
      data-feature={feature}
    >
      <Icon />
    </span>
  );
};

/** A dialog title led by the icon of the feature it sets up, as on the row that opens it */
export const FeatureTitle = ({
  children,
  feature,
}: {
  children: React.ReactNode;
  feature: Feature;
}): React.JSX.Element => (
  <span className={styles['feature-title']}>
    <FeatureIcon feature={feature} />
    {children}
  </span>
);

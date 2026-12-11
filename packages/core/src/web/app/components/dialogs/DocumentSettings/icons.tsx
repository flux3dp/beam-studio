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

/**
 * Stands in for a model without a silhouette (Lazervida, Miro UV): a plain machine body drawn on
 * MachineModelIcon's 108 × 80 grid with the silhouettes' line weight, in the same 1.35em × 1em box.
 */
export const GenericModelIcon = (): React.JSX.Element => (
  <span aria-hidden className={styles['model-icon-fallback']}>
    <svg fill="none" viewBox="0 0 108 80" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M15.2 24.9h77.6a5.6 5.6 0 0 1 5.6 5.6v24.6H9.6V30.5a5.6 5.6 0 0 1 5.6-5.6ZM9.6 34.2h88.8"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth={2.4}
      />
    </svg>
  </span>
);

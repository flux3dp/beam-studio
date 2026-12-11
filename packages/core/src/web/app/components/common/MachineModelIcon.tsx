import React from 'react';

import classNames from 'classnames';

import MachineModelIcons from '@core/app/icons/machine-models/MachineModelIcons';

import styles from './MachineModelIcon.module.scss';

type IconComponent = (typeof MachineModelIcons)[keyof typeof MachineModelIcons];

/**
 * Model silhouettes by model id (see `workArea` in `@core/app/constants/workarea-constants`).
 * Models of one family share a drawing. `beamgo` has no Beam Studio model id yet; it is listed so
 * the icon is ready when the model is added. Lazervida (flv1) and Miro UV (fuv1) have no drawing
 * and fall back to the caller's `fallback`.
 */
const iconByModel: Record<string, IconComponent> = {
  ado1: MachineModelIcons.Ador,
  beamgo: MachineModelIcons.Beamgo,
  fbb1b: MachineModelIcons.Beambox,
  fbb1p: MachineModelIcons.Beambox,
  fbb2: MachineModelIcons.Beambox,
  fbm1: MachineModelIcons.Beamo,
  fbm2: MachineModelIcons.Beamo,
  fhexa1: MachineModelIcons.Hexa,
  fhx2rf: MachineModelIcons.Hexa,
  fpm1: MachineModelIcons.Promark,
};

export const hasMachineModelIcon = (model?: null | string): boolean => Boolean(model && iconByModel[model]);

interface MachineModelIconProps {
  className?: string;
  /** Rendered when the model has no drawing; nothing is rendered when it is left out. */
  fallback?: React.ReactNode;
  model?: null | string;
}

/**
 * A model's line silhouette in a fixed 4:3 box that follows the text colour and font size
 * (`font-size` sets the height; the box is 1.35em wide so wide and narrow models line up in a list).
 */
const MachineModelIcon = ({ className, fallback = null, model }: MachineModelIconProps): React.ReactNode => {
  const Icon = model ? iconByModel[model] : undefined;

  if (!Icon) return fallback;

  return (
    <span aria-hidden className={classNames(styles.icon, className)} data-model={model}>
      <Icon />
    </span>
  );
};

/**
 * A plain machine body in the same box and line weight, for lists that give every machine an icon: the
 * `fallback` of a row whose model has no drawing (Lazervida, Miro UV, a model this version does not know).
 */
export const GenericMachineIcon = ({ className }: { className?: string }): React.JSX.Element => (
  <span aria-hidden className={classNames(styles.icon, className)} data-model-generic="">
    <MachineModelIcons.Generic />
  </span>
);

export default MachineModelIcon;

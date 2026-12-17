import type { AnnotatedWorkareaModel } from '@core/app/constants/workarea-constants';

export type ModelItem = {
  imageSrc: string;
  label: string;
  model: AnnotatedWorkareaModel;
};

/** The machine cards of the model picker. Their labels also name the model when setup is resumed. */
export const laserModelItems: ModelItem[] = [
  { imageSrc: 'core-img/init-panel/ador-real.png', label: 'Ador', model: 'ado1' },
  { imageSrc: 'core-img/init-panel/beamo-real.webp', label: 'beamo', model: 'fbm1' },
  { imageSrc: 'core-img/init-panel/beamo2-real.webp', label: 'beamo II', model: 'fbm2' },
  { imageSrc: 'core-img/init-panel/beambox-pro-real.png', label: 'Beambox (Pro)', model: 'fbb1p' },
  { imageSrc: 'core-img/init-panel/beambox-2-real.png', label: 'Beambox II', model: 'fbb2' },
  { imageSrc: 'core-img/init-panel/hexa-real.webp', label: 'HEXA', model: 'fhexa1' },
  { imageSrc: 'core-img/init-panel/hexa-rf-real.webp', label: 'HEXA RF', model: 'fhx2rf' },
];

/** Desktop only: BeamGo connects through Swiftray */
export const beamGoModelItem: ModelItem = {
  imageSrc: 'core-img/init-panel/beamgo-real.png',
  label: 'BeamGo',
  model: 'fbg1',
};

export const promarkModelItems: ModelItem[] = [
  { imageSrc: 'core-img/init-panel/promark-real.png', label: 'Promark', model: 'fpm1' },
  { imageSrc: 'core-img/init-panel/promark-safe-real.png', label: 'Promark (Safe+)', model: 'fpm1_safe' },
];

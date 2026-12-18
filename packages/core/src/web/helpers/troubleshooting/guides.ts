import type { WorkAreaModel } from '@core/app/constants/workarea-constants';

import { climate } from './climate';
import type { GuideContent, Model } from './content';
import { enclosures } from './enclosures';
import { readFlowchart } from './mermaid';
import { motion } from './motion';

export const guideCodes: Record<Model, number[]> = {
  fbb2: [900, 901, 902, 903, 904, 910, 912, 913, 916, 920, 921],
  fbm2: [900, 901, 902, 903, 904, 910, 912, 913, 929],
  fhx2rf: [901, 903, 904, 910, 912, 913, 916, 920, 921, 922],
};

export function hasGuide(model: undefined | WorkAreaModel, code: number): model is Model {
  return !!model && Object.hasOwn(guideCodes, model) && guideCodes[model as Model].includes(code);
}

const content = (model: Model, code: number): GuideContent => {
  if ([901, 903, 920, 929].includes(code)) return enclosures(model, code);

  if ([900, 902, 912, 913].includes(code)) return climate(model, code);

  return motion(model, code);
};

function buildGuide(model: Model, code: number) {
  const definition = content(model, code);

  return { ...definition, ...readFlowchart(definition.source) };
}

export type TroubleshootingGuide = ReturnType<typeof buildGuide>;

const guides = new Map<string, TroubleshootingGuide>();

export function getGuide(model: undefined | WorkAreaModel, code: number) {
  if (!hasGuide(model, code)) return;

  const key = model + '-' + code;
  const existing = guides.get(key);

  if (existing) return existing;

  const guide = buildGuide(model, code);

  guides.set(key, guide);

  return guide;
}

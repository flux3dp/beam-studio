import type { Builder, ProjectId } from '../types';

import { bookmark, dividers, notebook, pageHolder, protractor, winder } from './desk';
import { fractions, memory, pegboard, rods } from './learning';

export const builders: Partial<Record<ProjectId, Builder>> = {
  G41: fractions,
  G42: pegboard,
  G43: memory,
  G44: rods,
  G45: notebook,
  G46: dividers,
  G47: pageHolder,
  G48: winder,
  G49: protractor,
  G50: bookmark,
};

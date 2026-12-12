import type { Builder, ProjectId } from '../types';

import { clock } from './clock';
import { bobbin, earrings, floss, loom } from './craft';
import { flowerGrid, ornament, pennant, rack, rosette } from './decor';

export const builders: Partial<Record<ProjectId, Builder>> = {
  G21: clock,
  G22: flowerGrid,
  G23: ornament,
  G24: rack,
  G25: rosette,
  G26: pennant,
  G27: earrings,
  G28: bobbin,
  G29: loom,
  G30: floss,
};

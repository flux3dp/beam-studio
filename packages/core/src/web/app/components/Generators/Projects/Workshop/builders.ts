import type { Builder, ProjectId } from '../types';

import { house } from './house';
import { ruler } from './ruler';
import { stand } from './stand';
import { box, dividers, earrings } from './storage';
import { blanks, gauge, pencils, radii } from './workshop';

export const builders: Partial<Record<ProjectId, Builder>> = {
  G07: pencils,
  G09: box,
  G10: dividers,
  G16: earrings,
  G17: stand,
  G18: gauge,
  G19: blanks,
  G20: radii,
  G51: ruler,
  G52: house,
};

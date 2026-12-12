import type { Builder, ProjectId } from '../types';

import { backing, carrier, loyalty, tag } from './cards';
import { loom, pendant } from './craft';
import { dominoes, ticTacToe } from './games';
import { medallion, signs } from './shop';

export const builders: Partial<Record<ProjectId, Builder>> = {
  G31: loom,
  G32: pendant,
  G33: backing,
  G34: tag,
  G35: carrier,
  G36: loyalty,
  G37: signs,
  G38: medallion,
  G39: dominoes,
  G40: ticTacToe,
};

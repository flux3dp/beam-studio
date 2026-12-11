import type { WorkAreaModel } from '@core/app/constants/workarea-constants';

import { READING_EXAMPLE_MODEL, READING_EXAMPLE_PACK } from './manifest';
import { useFirstProjectGuideStore } from './store';
import type { StarterPack, StarterPackCopy } from './types';
import { isKnownModel, modelLabelOf } from './utils/machine';
import { getPackCopy } from './utils/packs';

export interface GuideExample {
  /** the pack's words in the active language; reading uses its name only */
  copy: StarterPackCopy;
  isPhysical: boolean;
  /** the model whose focus directions and articles the pages follow: the machine's, else beamo II */
  model: WorkAreaModel;
  /** a known machine of another model: the example is only an illustration for it */
  otherModelLabel: null | string;
  /** the physical edition's approved pack, or the project the reading edition illustrates */
  pack: StarterPack;
  /** the example image, bundled with the app (null for a pack without one) */
  picture: null | string;
  /** the printed width of the square image in whole centimetres ("5"), or null */
  sizeCm: null | string;
}

/**
 * What the pages show: the physical edition's own pack, or for reading the beamo II example
 * (approved or not: its picture, size and name illustrate, its recipe and stock are not shown).
 */
const useGuideExample = (): GuideExample => {
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const mode = useFirstProjectGuideStore((state) => state.mode);
  const approvedPack = useFirstProjectGuideStore((state) => state.pack);
  const isPhysical = mode === 'physical' && !!approvedPack;
  const pack = isPhysical ? approvedPack : READING_EXAMPLE_PACK;
  const machineModel = isKnownModel(machine?.model) ? machine.model : null;
  const sizeUnits = pack.artwork?.sizeUnits;

  return {
    copy: getPackCopy(pack),
    isPhysical,
    model: machineModel ?? READING_EXAMPLE_MODEL,
    otherModelLabel: machineModel && machineModel !== pack.model ? modelLabelOf(machineModel) : null,
    pack,
    picture: pack.artwork?.picture.path ?? null,
    // 10 scene units per mm, 100 per cm; said plainly ("about 5 × 5 cm"), not to the tenth of a mm
    sizeCm: sizeUnits ? String(Math.max(1, Math.round(sizeUnits / 100))) : null,
  };
};

export default useGuideExample;

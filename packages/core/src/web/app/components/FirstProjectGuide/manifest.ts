import type { WorkAreaModel } from '@core/app/constants/workarea-constants';

import type { StarterPack } from './types';

/**
 * The reviewed starter packs, one per exact machine model (docs/prd/first-project-guide.md §8).
 *
 * Empty on purpose: no artwork, material, focus directions or safety wording has passed the
 * hardware trial and the product and hardware-safety review yet. Until a pack with an
 * `approvedReview` is added here, every machine gets the reading edition, and the checklist keeps
 * its ordinary test-engraving instructions. Removing a pack is the rollback.
 */
export const STARTER_PACKS: ReadonlyArray<StarterPack> = [];

/**
 * The machine the reading edition is written for when it is opened without one, or for a machine
 * of a model the app does not know: beamo II, whose example image the guide shows
 */
export const READING_EXAMPLE_MODEL: WorkAreaModel = 'fbm2';

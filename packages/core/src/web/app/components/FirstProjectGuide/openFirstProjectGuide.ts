import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { isMobile } from '@core/app/stores/screenStore';

import { useFirstProjectGuideStore } from './store';
import type { OpenFirstProjectGuideOptions } from './types';
import { getApprovedPack } from './utils/packs';

export type { GuideMachine, OpenFirstProjectGuideOptions } from './types';

/**
 * Opens the first project guide in the editor (docs/prd/first-project-guide.md). The machine
 * checklist is its only entry point (`MachineChecklist/actions.ts`):
 *
 * - its no-machine state (also reached from Help): `openFirstProjectGuide({ onBackToChecklist })`
 *   reads the four steps with the example machine, stores nothing;
 * - the link under a machine's test-engraving steps (models without an approved starter, and
 *   phones): `openFirstProjectGuide({ machine, onBackToChecklist })` reads them for that machine,
 *   stores nothing;
 * - "Make your first project" on the test-engraving row, where `canMakeFirstProject` holds:
 *   `openFirstProjectGuide({ machine, onBackToChecklist, onComplete })` gives the physical edition
 *   (it is the reading edition if no approved starter exists for that exact model on a computer or
 *   tablet).
 *
 * Opening never imports, takes a photo or moves a machine. Opening it again starts a new attempt.
 */
export const openFirstProjectGuide = (options: OpenFirstProjectGuideOptions = {}): void => {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  useFirstProjectGuideStore.getState().open(options, { isMobile: isMobile(), opener });
};

/**
 * Whether the checklist's test-engraving row offers "Make your first project" for this model; else it
 * keeps "View steps", whose panel links to "Read the first project guide"
 */
export const canMakeFirstProject = (model: undefined | WorkAreaModel): boolean =>
  !isMobile() && !!getApprovedPack(model);

export const closeFirstProjectGuide = (): void => useFirstProjectGuideStore.getState().close();

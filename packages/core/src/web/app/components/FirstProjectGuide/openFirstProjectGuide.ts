import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { isMobile } from '@core/app/stores/screenStore';

import { useFirstProjectGuideStore } from './store';
import type { OpenFirstProjectGuideOptions } from './types';
import { getApprovedPack } from './utils/packs';

export type { GuideMachine, OpenFirstProjectGuideOptions } from './types';

/**
 * Opens the first project guide in the editor (docs/prd/first-project-guide.md). The machine
 * checklist is its only entry point:
 *
 * - no machine (Help, the no-machine state, the link under other models' instructions):
 *   `openFirstProjectGuide({ onBackToChecklist })` reads the four steps, stores nothing;
 * - a machine's test-engraving row: `openFirstProjectGuide({ machine, onBackToChecklist, onComplete })`
 *   gives the physical edition when an approved starter exists for that exact model on a computer
 *   or tablet, and the reading edition otherwise.
 *
 * Opening never imports, takes a photo or moves a machine. Opening it again starts a new attempt.
 */
export const openFirstProjectGuide = (options: OpenFirstProjectGuideOptions = {}): void => {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  useFirstProjectGuideStore.getState().open(options, { isMobile: isMobile(), opener });
};

/** Whether the checklist can offer "Make your first project" for this model (else "Read the first project guide") */
export const canMakeFirstProject = (model: undefined | WorkAreaModel): boolean =>
  !isMobile() && !!getApprovedPack(model);

export const closeFirstProjectGuide = (): void => useFirstProjectGuideStore.getState().close();

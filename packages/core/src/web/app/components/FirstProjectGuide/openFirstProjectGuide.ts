import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { isMobile } from '@core/app/stores/screenStore';

import { useFirstProjectGuideStore } from './store';
import type { GuideMachine, OpenFirstProjectGuideOptions } from './types';
import { isSameMachine } from './utils/machine';
import { getApprovedPack } from './utils/packs';

export type { GuideIntent, GuideMachine, OpenFirstProjectGuideOptions } from './types';

/**
 * Whether `machine` is the editor's target right now: the machine selected in the top bar, and
 * still listed by discovery (the top bar answers with discovery's latest record of it). Compared by
 * serial or UUID, never by name, model or address.
 */
export const isEditorTarget = (machine: null | Pick<GuideMachine, 'serial' | 'uuid'> | undefined): boolean =>
  isSameMachine(machine, TopBarController.getSelectedDevice());

/**
 * Opens the first project guide in the editor (docs/prd/first-engraving-onboarding.md). The machine
 * checklist is its only entry point (`MachineChecklist/actions.ts`):
 *
 * - reading, `intent: 'read'`: from the no-machine state (also reached from Help) with the example
 *   machine, or from a machine's row for that machine. Stores nothing, calls no machine.
 * - making, `intent: 'make'` ("Engrave the example" on the test-engraving row): the physical
 *   edition, only for the exact model of an approved pack, on a computer or tablet, while that
 *   machine is the editor's selected, discovered target, and with the checklist's completion. If any
 *   of that does not hold any more, it opens the reading edition instead.
 *
 * Opening never imports, takes a photo or moves a machine. Opening it again starts a new attempt.
 */
export const openFirstProjectGuide = (options: OpenFirstProjectGuideOptions = {}): void => {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const intent = options.intent ?? (options.onComplete ? 'make' : 'read');

  useFirstProjectGuideStore.getState().open(
    { ...options, intent },
    {
      isMobile: isMobile(),
      // asked only for a make request: reading never looks at a machine
      isTargetLive: intent === 'make' && isEditorTarget(options.machine),
      opener,
    },
  );
};

/**
 * Whether the checklist's test-engraving row can offer "Engrave the example" for this model: an
 * approved pack for exactly this model, and not a phone. A lookup without side effects; whether the
 * machine is the editor's live target is a separate question (`isEditorTarget`).
 */
export const canMakeFirstProject = (model: undefined | WorkAreaModel): boolean =>
  !isMobile() && !!getApprovedPack(model);

export const closeFirstProjectGuide = (): void => useFirstProjectGuideStore.getState().close();

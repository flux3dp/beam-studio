import { match } from 'ts-pattern';

import { canMakeFirstProject, isEditorTarget } from '@core/app/components/FirstProjectGuide/openFirstProjectGuide';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { maintenanceKeyFor } from '@core/helpers/machineChecklist/identity';
import type { ChecklistTask } from '@core/helpers/machineChecklist/types';
import { getRecord } from '@core/helpers/maintenance/records';

import type { ChecklistMachine } from '../useChecklistMachine';

/** Why a supported step cannot be started right now; the row stays visible with this reason. */
export type UnavailableReason = 'computer_only' | 'looking_for' | 'maintenance_offline' | 'offline';

export interface PrimaryActionState {
  available: boolean;
  /**
   * For the test-engraving row: an approved first project exists for this model and the machine is
   * the editor's selected, live target on a computer or tablet, so the row engraves the example
   */
  firstProject?: boolean;
  /** For the maintenance row: the key to open the maintenance checklist on */
  maintenanceKey?: string;
  reason?: UnavailableReason;
}

/**
 * Whether a row's own workflow can start for this machine now. Calibration needs this exact machine
 * live and a computer; the test-engraving row engraves the example with the first project guide for
 * a model with an approved starter on a computer or tablet while this exact machine is the editor's
 * selected, live target, otherwise it opens its reading panel, so it can always open; the
 * maintenance checklist needs the machine to be selectable there (live, or already known to it)
 * under a key no other entry shares.
 */
export const getPrimaryActionState = (
  task: ChecklistTask,
  machine: Pick<ChecklistMachine, 'availability' | 'key' | 'liveDevice' | 'model'>,
  { isMobile }: { isMobile: boolean },
): PrimaryActionState =>
  match(task)
    .with(
      'test-engraving',
      (): PrimaryActionState => ({
        available: true,
        // the model question first: it is free, the target one asks the top bar
        firstProject:
          !isMobile &&
          canMakeFirstProject(machine.model as undefined | WorkAreaModel) &&
          machine.availability === 'live' &&
          isEditorTarget(machine.liveDevice),
      }),
    )
    .with('camera-basic', (): PrimaryActionState => {
      if (isMobile) return { available: false, reason: 'computer_only' };

      if (machine.availability === 'looking') return { available: false, reason: 'looking_for' };

      if (machine.availability === 'offline') return { available: false, reason: 'offline' };

      return { available: true };
    })
    .with('maintenance-review', (): PrimaryActionState => {
      const maintenanceKey = maintenanceKeyFor(machine.key, machine.liveDevice);

      if (maintenanceKey && (machine.liveDevice || getRecord(maintenanceKey))) {
        return { available: true, maintenanceKey };
      }

      return { available: false, reason: 'maintenance_offline' };
    })
    .exhaustive();

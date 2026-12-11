import { isIdExist } from '@core/app/actions/dialog-controller';
import { calibrateCamera } from '@core/app/components/dialogs/camera';
import {
  MAINTENANCE_CHECKLIST_DIALOG_ID,
  showMaintenanceChecklist,
} from '@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist';
import type { GuideMachine } from '@core/app/components/FirstProjectGuide/openFirstProjectGuide';
import { openFirstProjectGuide } from '@core/app/components/FirstProjectGuide/openFirstProjectGuide';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { isMobile } from '@core/app/stores/screenStore';
import getDevice from '@core/helpers/device/get-device';
import { checkIsAtEditor, isAtPage } from '@core/helpers/hashHelper';
import { serialOfKey, uuidOfKey } from '@core/helpers/machineChecklist/identity';
import { completeTestEngraving, getTaskRevision, recordTaskResult } from '@core/helpers/machineChecklist/progress';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { closeMachineChecklist, showMachineChecklist, showMachineChecklistForDevice } from './showMachineChecklist';
import type { ChecklistMachine } from './useChecklistMachine';
import { machineLabel } from './useChecklistMachine';
import type { FocusTarget } from './useMachineChecklistStore';
import { useMachineChecklistStore } from './useMachineChecklistStore';

/** Back to the list the operator left, unless they have left the editor or opened another list since. */
const returnTo = (machineKey: string | undefined, focusTarget?: FocusTarget): void => {
  if (isAtPage('editor')) showMachineChecklist(machineKey, { focusTarget, switchIfOpen: false });
};

/**
 * Runs the ordinary basic camera calibration for the captured machine and credits only its positive
 * completion, to that machine, unless the row was changed while it ran. A cancel, a failure, a busy
 * machine or a lost connection credits nothing. The checklist steps aside while calibration has focus.
 */
export const launchCalibration = async (machineKey: string, device: IDeviceInfo): Promise<void> => {
  // the guards of Machines > Calibration > Calibrate Camera: editor only, and not on a phone
  if (isMobile() || !checkIsAtEditor()) return;

  const revision = getTaskRevision(machineKey, 'camera-basic');
  let completed = false;

  closeMachineChecklist();

  try {
    completed = await calibrateCamera(device);
  } catch (error) {
    console.error('Camera calibration from the machine checklist failed', error);
  }

  if (completed) recordTaskResult(machineKey, 'camera-basic', revision, 'calibration-result');

  returnTo(machineKey, 'camera-basic');
};

/**
 * Hands over to this machine's maintenance checklist. Opening, switching away or closing it logs no
 * maintenance task; on return the row offers "I've reviewed the checklist".
 */
export const openMaintenanceReview = (machineKey: string, maintenanceKey: string): void => {
  if (isIdExist(MAINTENANCE_CHECKLIST_DIALOG_ID)) return;

  closeMachineChecklist();
  useMachineChecklistStore.getState().offerReview(machineKey);
  showMaintenanceChecklist(maintenanceKey, () => returnTo(machineKey, 'maintenance-review'));
};

/** The ordinary machine picker; the checklist then opens on the machine picked, or comes back as it was. */
export const selectMachineForChecklist = async (): Promise<void> => {
  closeMachineChecklist();

  const { device } = await getDevice(true);

  if (!isAtPage('editor')) return;

  if (device) showMachineChecklistForDevice(device);
  else returnTo(undefined);
};

/**
 * The machine as the first project guide binds it: the checklist's own identity (the serial or UUID
 * of its key, completed by the live device), with the name and model the checklist shows
 */
const guideMachineOf = ({ key, liveDevice, model, name }: ChecklistMachine): GuideMachine => ({
  model: model as WorkAreaModel,
  name,
  serial: serialOfKey(key) ?? liveDevice?.serial,
  uuid: uuidOfKey(key) ?? liveDevice?.uuid,
});

/**
 * "Engrave the example" on the test-engraving row of a selected, live machine whose model has an
 * approved starter: the guide's physical edition, bound to this machine (it reads instead if that no
 * longer holds when it opens). Only its "I made this piece" marks the row done, for this machine's
 * key whichever list is open by then. The checklist steps aside while the guide is open; "Back to
 * checklist" returns to this machine's list, on the row.
 */
export const makeFirstProject = (machine: ChecklistMachine): void => {
  const { key } = machine;

  closeMachineChecklist();
  openFirstProjectGuide({
    intent: 'make',
    machine: guideMachineOf(machine),
    machineLabel: machineLabel(machine),
    onBackToChecklist: () => returnTo(key, 'test-engraving'),
    onComplete: () => {
      // the guide shows a rejection as "could not be saved" with Retry; the row keeps it as Not saved meanwhile
      if (!completeTestEngraving(key)) throw new Error('The test engraving could not be saved on this device');

      // back on the list, the row's check lands for the piece just made
      useMachineChecklistStore.getState().land({ machineKey: key, task: 'test-engraving' });
    },
  });
};

/**
 * "Read the first project guide": the guide's reading edition, which records nothing. From a
 * machine's test-engraving steps it names that machine and returns to its row; from the no-machine
 * state it reads with its example machine and returns there.
 */
export const readFirstProjectGuide = (machine?: ChecklistMachine): void => {
  closeMachineChecklist();
  openFirstProjectGuide({
    intent: 'read',
    machine: machine ? guideMachineOf(machine) : undefined,
    machineLabel: machine ? machineLabel(machine) : undefined,
    onBackToChecklist: () => returnTo(machine?.key, machine ? 'test-engraving' : 'read-guide'),
  });
};

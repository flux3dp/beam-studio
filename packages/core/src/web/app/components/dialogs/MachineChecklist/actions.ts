import { isIdExist } from '@core/app/actions/dialog-controller';
import { calibrateCamera } from '@core/app/components/dialogs/camera';
import {
  MAINTENANCE_CHECKLIST_DIALOG_ID,
  showMaintenanceChecklist,
} from '@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist';
import { isMobile } from '@core/app/stores/screenStore';
import getDevice from '@core/helpers/device/get-device';
import { checkIsAtEditor, isAtPage } from '@core/helpers/hashHelper';
import { getTaskRevision, recordTaskResult } from '@core/helpers/machineChecklist/progress';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { closeMachineChecklist, showMachineChecklist, showMachineChecklistForDevice } from './showMachineChecklist';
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

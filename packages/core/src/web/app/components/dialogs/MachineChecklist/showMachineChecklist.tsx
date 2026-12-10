import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { getLastOpened, keyForUuid, rememberMachine, setLastOpened } from '@core/helpers/machineChecklist/progress';
import storage from '@core/implementations/storage';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import type { FocusTarget } from './useMachineChecklistStore';
import { useMachineChecklistStore } from './useMachineChecklistStore';

import MachineChecklist from './index';

export const DIALOG_ID = 'machine-checklist';

export const closeMachineChecklist = (): void => popDialogById(DIALOG_ID);

interface ShowOptions {
  focusTarget?: FocusTarget;
  /** An explicit open switches an open checklist to this machine; a return from a child workflow does not. */
  switchIfOpen?: boolean;
}

/**
 * Opens the checklist for a machine key, or in its "select a machine" state without one. Returns
 * whether it opened (or switched).
 */
export const showMachineChecklist = (
  machineKey?: null | string,
  { focusTarget, switchIfOpen = true }: ShowOptions = {},
): boolean => {
  const store = useMachineChecklistStore.getState();

  if (machineKey) setLastOpened(machineKey);

  if (isIdExist(DIALOG_ID)) {
    if (!switchIfOpen || !machineKey || store.machineKey === machineKey) return false;

    store.setMachineKey(machineKey);

    return true;
  }

  // Seed before mounting, so the first render is already this open's machine
  store.reset(machineKey ?? undefined, focusTarget);
  addDialogComponent(DIALOG_ID, <MachineChecklist onClose={closeMachineChecklist} />);

  return true;
};

/** From the selected-machine menu: the captured machine, never another one. */
export const showMachineChecklistForDevice = (device: IDeviceInfo): void => {
  showMachineChecklist(rememberMachine(device));
};

/**
 * From Help: the selected machine (live or, offline, as far as this profile knows it), otherwise the
 * last checklist opened here, otherwise the "select a machine" state. Never a guess from the
 * machines that happen to be nearby.
 */
export const showMachineChecklistFromHelp = (): void => {
  const selected = TopBarController.getSelectedDevice();
  const key =
    (selected ? rememberMachine(selected) : null) ?? keyForUuid(storage.get('selected-device')) ?? getLastOpened();

  showMachineChecklist(key);
};

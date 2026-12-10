import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

import { useMaintenanceStore } from './useMaintenanceStore';

import MaintenanceChecklist from './index';

export const MAINTENANCE_CHECKLIST_DIALOG_ID = 'maintenance-checklist';

/**
 * Opens the maintenance checklist, on `initialMachineKey` when given; does nothing while it is open.
 * `onClosed` runs after this open's dialog is closed (the machine checklist uses it to come back
 * when the operator returns).
 */
export const showMaintenanceChecklist = (initialMachineKey?: string, onClosed?: () => void): void => {
  if (isIdExist(MAINTENANCE_CHECKLIST_DIALOG_ID)) return;

  // Seed before mounting so the first render already has this open's state, rather than the
  // previous session's leftovers plus a correcting effect.
  useMaintenanceStore.getState().reset(initialMachineKey);
  addDialogComponent(
    MAINTENANCE_CHECKLIST_DIALOG_ID,
    <MaintenanceChecklist
      onClose={() => {
        popDialogById(MAINTENANCE_CHECKLIST_DIALOG_ID);
        onClosed?.();
      }}
    />,
  );
};

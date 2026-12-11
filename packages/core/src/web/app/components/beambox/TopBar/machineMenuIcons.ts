import type React from 'react';

import MachineMenuIcons from '@core/app/icons/machine-menu/MachineMenuIcons';

export type MachineMenuKey =
  | 'dashboard'
  | 'machine-checklist'
  | 'machine-info'
  | 'maintenance-checklist'
  | 'select-machine';

/**
 * The leading icon of each item of the top bar's machine menu, by item key. Every item has one, so a new item
 * cannot be added without choosing its icon here.
 */
export const machineMenuIcons: Record<MachineMenuKey, React.ComponentType<{ className?: string }>> = {
  dashboard: MachineMenuIcons.Dashboard,
  'machine-checklist': MachineMenuIcons.MachineChecklist,
  'machine-info': MachineMenuIcons.MachineInfo,
  'maintenance-checklist': MachineMenuIcons.MaintenanceChecklist,
  'select-machine': MachineMenuIcons.SelectMachine,
};

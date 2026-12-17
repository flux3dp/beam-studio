import MachineMenuIcons from '@core/app/icons/machine-menu/MachineMenuIcons';

export type MachineMenuKey =
  | 'auto-photo'
  | 'dashboard'
  | 'job-history'
  | 'machine-checklist'
  | 'machine-info'
  | 'machine-list'
  | 'maintenance-checklist'
  | 'select-machine';

/**
 * The leading icon of each item of the top bar's machine menu, by item key. Every item has one, so a new item
 * cannot be added without choosing its icon here.
 */
export const machineMenuIcons = {
  'auto-photo': MachineMenuIcons.AutoPhoto,
  dashboard: MachineMenuIcons.Dashboard,
  'job-history': MachineMenuIcons.History,
  'machine-checklist': MachineMenuIcons.MachineChecklist,
  'machine-info': MachineMenuIcons.MachineInfo,
  'machine-list': MachineMenuIcons.MachineList,
  'maintenance-checklist': MachineMenuIcons.MaintenanceChecklist,
  'select-machine': MachineMenuIcons.SelectMachine,
} satisfies Record<MachineMenuKey, (typeof MachineMenuIcons)[keyof typeof MachineMenuIcons]>;

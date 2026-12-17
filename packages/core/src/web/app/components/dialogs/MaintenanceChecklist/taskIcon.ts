import type { MaintenanceTaskKey } from '@core/app/constants/maintenance';

// HEXA RF inspects the same optical path on unboxing rather than monthly.
export const taskIcon = (key: MaintenanceTaskKey) =>
  `core-img/maintenance/${key === 'optical_unboxing' ? 'optical_inspection' : key}.webp`;

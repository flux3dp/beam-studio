import type { WorkAreaModel } from './workarea-constants';

// The background task and the machine menu must agree on camera support.
export const autoFullAreaPreviewModels: ReadonlySet<WorkAreaModel> = new Set<WorkAreaModel>(['fbb2', 'fbm2', 'fhx2rf']);

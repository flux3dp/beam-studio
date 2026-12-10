import { adorModels, promarkModels } from '@core/app/actions/beambox/constant';
import { getScheduleForModel } from '@core/app/constants/maintenance';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { checkFpm1 } from '@core/helpers/checkFeature';

import type { ChecklistTask } from './types';
import { CHECKLIST_TASKS } from './types';

/**
 * Laser models with the standard basic camera path (and a first test engraving): beamo, beamo II,
 * Beambox/Pro, Beambox II, HEXA, HEXA RF and Ador. Promark joins where the platform supports it
 * (desktop only, like the rest of Promark). Oblique, second-camera, module and advanced calibration
 * add no tasks of their own.
 */
const LASER_MODELS: ReadonlySet<string> = new Set(['fbm1', 'fbm2', 'fbb1b', 'fbb1p', 'fbb2', 'fhexa1', 'fhx2rf']);

const isRecognizedLaser = (model: string): boolean =>
  LASER_MODELS.has(model) ||
  (adorModels as ReadonlySet<string>).has(model) ||
  ((promarkModels as ReadonlySet<string>).has(model) && checkFpm1());

/**
 * The rows a model's checklist shows, in display order. Unsupported rows are left out (and out of
 * the totals) but their saved decisions stay, so they read again once the model is supported. An
 * unknown model gets no rows: the checklist says no steps are available.
 */
export const getApplicableTasks = (model: string | undefined): ChecklistTask[] => {
  if (!model) return [];

  return CHECKLIST_TASKS.filter((task) => {
    if (task === 'maintenance-review') return Boolean(getScheduleForModel(model as WorkAreaModel));

    return isRecognizedLaser(model);
  });
};

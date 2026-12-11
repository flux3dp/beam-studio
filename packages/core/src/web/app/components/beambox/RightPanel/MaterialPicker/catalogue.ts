import type { WorkAreaModel } from '@core/app/constants/workarea-constants';

/**
 * Where the material picker replaces the preset list (docs/prd/material-picker.md §7.1). The picker
 * lists every visible preset of the model and module, each built-in under its material from
 * presetNames.ts with the numbers of presets.ts; this file only decides which document models take
 * part.
 *
 * Until 2026-12-11 it also held the reviewed subset of keys shown as guided material rows, the rest
 * waiting one level down in a Preset list. That split is retired (PRD open decision 3): a row only
 * restates its preset's own label, so every preset now sits on the first level.
 */

/** Document models with the picker: the non-Promark 2D laser models of PRD §10 steps 2–3. */
export const guidedModels: ReadonlySet<WorkAreaModel> = new Set<WorkAreaModel>([
  'ado1',
  'fbb1b',
  'fbb1p',
  'fbb2',
  'fbm1',
  'fbm2',
  'fhexa1',
  'fhx2rf',
]);

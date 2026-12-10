import type { WorkAreaModel } from '@core/app/constants/workarea-constants';

/**
 * Which built-in presets the material picker offers as guided choices (docs/prd/material-picker.md
 * §8, "Classification policy"). Material, thickness and process come from presetNames.ts and the
 * numbers from presets.ts; this file only decides which keys and document models take part.
 *
 * Review status: PROPOSED. The PRD asks a FLUX materials specialist to approve each entry and its
 * context (open decision 1). Nobody has signed this list off yet; it holds the first set the PRD
 * names (the wood and acrylic variants, plus the guarded beamo diode row of scenario M5) and
 * nothing whose preparation the labels cannot state. Everything else stays reachable through the
 * picker's Preset list.
 */

/** Document models with a guided catalogue: the non-Promark 2D laser models of PRD §10 steps 2–3. */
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

/** Built-in preset keys offered as guided rows, in presets.ts order. */
export const guidedPresetKeys: ReadonlyArray<string> = [
  'wood_3mm_cutting',
  'wood_5mm_cutting',
  'wood_7mm_cutting',
  'wood_8mm_cutting',
  'wood_10mm_cutting',
  'wood_engraving',
  'wood_plywood_3mm_cutting',
  'wood_plywood_5mm_cutting',
  'wood_plywood_engraving',
  'wood_solid_3mm_cutting',
  'wood_solid_5mm_cutting',
  'wood_solid_engraving',
  'acrylic_3mm_cutting',
  'acrylic_5mm_cutting',
  'acrylic_7mm_cutting',
  'acrylic_8mm_cutting',
  'acrylic_10mm_cutting',
  'acrylic_engraving',
  // beamo only, guarded by the diode add-on (ConfigPanel/presetAvailability.ts)
  'stainless_steel_bw_engraving_diode',
];

/**
 * Keys held out of the guided rows on purpose, with the reason; they remain in the Preset list.
 * Not exhaustive: every key absent from guidedPresetKeys is held out until it is reviewed.
 */
export const heldOutPresetKeys: Readonly<Record<string, string>> = {
  acrylic_film_3mm_cutting: 'labelled "Acrylic (With Film)": the film is a preparation that needs review',
  acrylic_film_5mm_cutting: 'labelled "Acrylic (With Film)": the film is a preparation that needs review',
  acrylic_film_engraving: 'labelled "Acrylic (With Film)": the film is a preparation that needs review',
  black_acrylic_3mm_cutting: 'cutting is "Black Acrylic", engraving is "Opaque Acrylic": needs one classification',
  black_acrylic_5mm_cutting: 'cutting is "Black Acrylic", engraving is "Opaque Acrylic": needs one classification',
  black_acrylic_engraving: 'cutting is "Black Acrylic", engraving is "Opaque Acrylic": needs one classification',
  steel_engraving_spray_engraving: 'the key names a spray preparation that the "Metal / Engraving" label does not show',
};

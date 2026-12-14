import { MATERIAL_CATEGORIES } from '@core/app/constants/material-catalog/constants';
import type { MaterialLibraryExport } from '@core/app/stores/materialStore/types';

type Check = (value: unknown) => boolean;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isString: Check = (value) => typeof value === 'string';
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || check(value);
const listOf =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(check);
const recordOf =
  (check: Check): Check =>
  (value) =>
    isRecord(value) && Object.values(value).every(check);
/** LocalizedString */
const isName: Check = (value) => isString(value) || recordOf(isString)(value);
/** settings[scope][module] = values */
const isSettings = recordOf(recordOf(isRecord));

const isMaterial: Check = (value) =>
  isRecord(value) &&
  isString(value.id) &&
  (MATERIAL_CATEGORIES as unknown[]).includes(value.category) &&
  (isName(value.name) || isString(value.nameKey)) &&
  Array.isArray(value.presets) &&
  optional(isString)(value.image) &&
  optional(isString)(value.coverColor) &&
  optional(listOf(isString))(value.tags);
const isPreset: Check = (value) =>
  isRecord(value) &&
  isString(value.id) &&
  isString(value.materialId) &&
  isName(value.name) &&
  isSettings(value.settings);
const isVariant: Check = (value) =>
  isRecord(value) &&
  isString(value.id) &&
  isString(value.materialId) &&
  [value.thicknessNum, value.thicknessDen].every((part) => part === undefined || typeof part === 'number');

/**
 * Whether a parsed file has the shape the store and the browser read without checking.
 * An imported file is persisted as is, so one bad entry would break the browser on every open.
 */
export const isMaterialLibrary = (data: unknown): data is MaterialLibraryExport =>
  isRecord(data) &&
  data.type === 'flux-material-library' &&
  optional(listOf(isMaterial))(data.userMaterials) &&
  optional(listOf(isPreset))(data.userPresets) &&
  optional(listOf(isVariant))(data.userVariants) &&
  optional(listOf(isString))(data.disabledPresetIds) &&
  optional(listOf(isString))(data.pinnedVariantIds) &&
  optional(recordOf(isSettings))(data.presetOverrides);

/** A legacy preset export: a list of flat preset objects */
export const isLegacyPresetList = listOf(isRecord);

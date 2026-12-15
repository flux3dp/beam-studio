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
const oneOf =
  (...allowed: unknown[]): Check =>
  (value) =>
    allowed.includes(value);
/** Every field named must pass its check; a field left out of `shape` is not read by the app */
const shapeOf =
  (shape: Record<string, Check>): Check =>
  (value) =>
    isRecord(value) && Object.entries(shape).every(([key, check]) => check(value[key]));

const isNumber: Check = (value) => typeof value === 'number' && Number.isFinite(value);
/** LocalizedString */
const isText: Check = (value) => isString(value) || recordOf(isString)(value);
/**
 * settings[scope][module] = values. The values themselves are not checked: a preset migrated
 * from a legacy file may carry keys of any shape, and apply only reads the config keys it knows.
 */
const isSettings = recordOf(recordOf(isRecord));
/** An overlay cell may also rename the preset; the name is rendered as is */
const isOverlay = recordOf(recordOf(shapeOf({ name: optional(isString) })));

// Every optional field of IMaterial.d.ts is listed: the browser reads them all without checking
const variantShape = {
  id: isString,
  image: optional(isString),
  thicknessDen: optional(isNumber),
  thicknessNum: optional(isNumber),
  thicknessUnit: optional(oneOf('inch', 'mm')),
};
const presetShape = {
  groupId: optional(isString),
  id: isString,
  legacyKey: optional(isString),
  name: optional(isText),
  nameKey: optional(isString),
  settings: isSettings,
  variantId: optional(isString),
};
const hasName: Check = (value) => isRecord(value) && (value.name !== undefined || value.nameKey !== undefined);

const isMaterial: Check = (value) =>
  hasName(value) &&
  shapeOf({
    category: oneOf(...MATERIAL_CATEGORIES),
    coverColor: optional(isString),
    description: optional(isText),
    descriptionKey: optional(isString),
    id: isString,
    image: optional(isString),
    name: optional(isText),
    nameKey: optional(isString),
    presets: listOf(shapeOf(presetShape)),
    regions: optional(listOf(isString)),
    shopLinks: optional(recordOf(isString)),
    tags: optional(listOf(isString)),
    variants: optional(listOf(shapeOf(variantShape))),
  })(value);
const isPreset: Check = (value) => hasName(value) && shapeOf({ ...presetShape, materialId: isString })(value);
const isVariant = shapeOf({ ...variantShape, materialId: isString });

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
  optional(recordOf(isOverlay))(data.presetOverrides);

/** A legacy preset export: a list of flat preset objects */
export const isLegacyPresetList = listOf(isRecord);

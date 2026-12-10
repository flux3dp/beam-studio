import { inchLabels, presetNames } from '@core/app/constants/presetNames';
import type { ILang } from '@core/interfaces/ILang';
import type { Preset } from '@core/interfaces/ILayerConfig';

import { buildHaystack, getSearchTerms, matchesTerms } from './search';

/** A built-in preset is identified by its key, a custom one by its exact name: two distinct kinds. */
export type PresetIdentity = { key: string; kind: 'builtin' } | { kind: 'custom'; name: string };

/** The value the panel's preset handler and `data-configName` use for an identity. */
export const getIdentityValue = (identity: PresetIdentity): string =>
  identity.kind === 'builtin' ? identity.key : identity.name;

export const isSameIdentity = (a: null | PresetIdentity | undefined, b: null | PresetIdentity | undefined): boolean =>
  !!a && !!b && a.kind === b.kind && getIdentityValue(a) === getIdentityValue(b);

export interface PickerEntry {
  /**
   * Set on a custom preset whose name another custom preset also has, or that is a built-in key or
   * label: the name cannot tell them apart, so the entry cannot be chosen
   */
  ambiguous: boolean;
  /** normalised search text */
  haystack: string;
  /** unique in the index: React key and focus return */
  id: string;
  identity: PresetIdentity;
  /** the built-in's display name, or the custom name verbatim */
  label: string;
  preset: Preset;
}

export interface MaterialVariant extends PickerEntry {
  material: string;
  materialLabel: string;
  process?: string;
  processLabel?: string;
  thicknessLabel: string;
  thicknessMm?: number;
}

export interface MaterialGroup {
  id: string;
  label: string;
  /** numeric thickness ascending, then the ones without; manager order otherwise */
  variants: MaterialVariant[];
}

export interface MaterialIndex {
  /** every preset of the list, manager order: the Preset list */
  all: PickerEntry[];
  /** custom presets, manager order: My presets */
  custom: PickerEntry[];
  /** guided material groups, ordered by their first member in the list */
  materials: MaterialGroup[];
}

interface Options {
  /** built-in keys the guided catalogue covers (catalogue.ts) */
  guidedKeys: ReadonlySet<string>;
  isInch: boolean;
  lang: ILang;
}

/** "3 mm", or in inch mode the curated fraction followed by the exact size: "1/8″ (3 mm)". */
export const formatThickness = (thicknessMm: number | undefined, isInch: boolean, lang: ILang): string => {
  if (thicknessMm === undefined) return lang.material_picker.thickness_unspecified;

  const mm = `${thicknessMm} mm`;

  return isInch && inchLabels[thicknessMm] ? `${inchLabels[thicknessMm]} (${mm})` : mm;
};

const getBuiltinLabel = (preset: Preset): string => preset.name || preset.key || '';

/**
 * Derives the picker's catalogue from the visible preset list of the current model and module
 * (getPresetsList): hidden presets are already gone, custom ones kept as they are. Never parses
 * display strings or key suffixes: material, thickness and process come from presetNames.ts.
 */
export const buildMaterialIndex = (presets: Preset[], { guidedKeys, isInch, lang }: Options): MaterialIndex => {
  const { materials: materialLabels, presets: processLabels } = lang.beambox.right_panel.laser_panel.dropdown;
  const builtinNames = new Set<string>();
  const customNameCount = new Map<string, number>();

  presets.forEach((preset) => {
    if (preset.isDefault) {
      if (preset.key) builtinNames.add(preset.key);

      if (preset.name) builtinNames.add(preset.name);
    } else if (preset.name) {
      customNameCount.set(preset.name, (customNameCount.get(preset.name) ?? 0) + 1);
    }
  });

  const all: PickerEntry[] = [];
  const custom: PickerEntry[] = [];
  const groups = new Map<string, MaterialVariant[]>();

  presets.forEach((preset, index) => {
    if (!preset.isDefault) {
      // a custom preset without a name cannot be referred to by the layer
      if (!preset.name) return;

      const entry: PickerEntry = {
        ambiguous: customNameCount.get(preset.name)! > 1 || builtinNames.has(preset.name),
        haystack: buildHaystack([preset.name]),
        id: `custom-${index}`,
        identity: { kind: 'custom', name: preset.name },
        label: preset.name,
        preset,
      };

      all.push(entry);
      custom.push(entry);

      return;
    }

    if (!preset.key) return;

    const label = getBuiltinLabel(preset);
    const identity: PresetIdentity = { key: preset.key, kind: 'builtin' };

    all.push({
      ambiguous: false,
      haystack: buildHaystack([label]),
      id: `builtin-${preset.key}`,
      identity,
      label,
      preset,
    });

    const def = presetNames[preset.key];

    if (!guidedKeys.has(preset.key) || !def) return;

    const materialLabel = materialLabels[def.material] ?? def.material;
    const processLabel = def.preset ? processLabels[def.preset] : undefined;
    const variant: MaterialVariant = {
      ambiguous: false,
      haystack: buildHaystack([
        materialLabel,
        label,
        processLabel,
        def.thicknessMm !== undefined && `${def.thicknessMm}mm`,
        def.thicknessMm !== undefined && inchLabels[def.thicknessMm],
      ]),
      id: `material-${preset.key}`,
      identity,
      label,
      material: def.material,
      materialLabel,
      preset,
      process: def.preset,
      processLabel,
      thicknessLabel: formatThickness(def.thicknessMm, isInch, lang),
      thicknessMm: def.thicknessMm,
    };

    groups.set(def.material, [...(groups.get(def.material) ?? []), variant]);
  });

  const materials: MaterialGroup[] = [];

  groups.forEach((variants, material) => {
    // one variant per thickness and process, or the row cannot say which one it is: drop them all
    const signature = (v: MaterialVariant) => `${v.thicknessMm ?? '-'}|${v.process ?? '-'}`;
    const counts = new Map<string, number>();

    variants.forEach((v) => counts.set(signature(v), (counts.get(signature(v)) ?? 0) + 1));

    const unique = variants
      .filter((v) => counts.get(signature(v)) === 1)
      .map((v, order) => ({ order, v }))
      .sort((a, b) => {
        const ta = a.v.thicknessMm ?? Number.POSITIVE_INFINITY;
        const tb = b.v.thicknessMm ?? Number.POSITIVE_INFINITY;

        return ta === tb ? a.order - b.order : ta - tb;
      })
      .map(({ v }) => v);

    if (unique.length) materials.push({ id: material, label: unique[0].materialLabel, variants: unique });
  });

  return { all, custom, materials };
};

export interface SearchResult {
  count: number;
  custom: PickerEntry[];
  materials: MaterialGroup[];
}

/**
 * The first step's rows for a query: custom presets whose name matches, and one row per material
 * that has a matching variant, carrying only those variants (a thickness in the query narrows them).
 */
export const searchMaterialIndex = (index: MaterialIndex, query: string): SearchResult => {
  const terms = getSearchTerms(query);
  const custom = index.custom.filter((entry) => matchesTerms(entry.haystack, terms));
  const materials = index.materials
    .map((group) => ({ ...group, variants: group.variants.filter((v) => matchesTerms(v.haystack, terms)) }))
    .filter((group) => group.variants.length > 0);

  return { count: custom.length + materials.length, custom, materials };
};

/** The Preset list for a query, matched against the original labels and custom names only. */
export const searchPresetList = (index: MaterialIndex, query: string): PickerEntry[] => {
  const terms = getSearchTerms(query);

  return index.all.filter((entry) => matchesTerms(entry.haystack, terms));
};

/** The preset of the visible list an identity stands for, or null when it is gone or ambiguous. */
export const findPresetByIdentity = (presets: Preset[], identity: PresetIdentity): null | Preset => {
  if (identity.kind === 'builtin') {
    return presets.find((p) => p.isDefault && p.key === identity.key) ?? null;
  }

  const matches = presets.filter((p) => !p.isDefault && p.name === identity.name);
  const clashesWithBuiltin = presets.some((p) => p.isDefault && (p.key === identity.name || p.name === identity.name));

  return matches.length === 1 && !clashesWithBuiltin ? matches[0] : null;
};

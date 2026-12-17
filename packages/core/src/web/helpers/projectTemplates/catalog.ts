import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { workareaOptions, workAreaSet } from '@core/app/constants/workarea-constants';
import { getStarterExampleKey } from '@core/helpers/menubar/exampleFiles';
import type { ExampleFileKey } from '@core/helpers/menubar/exampleList';

import { fluxPicks } from './fluxPicks';
import { getActiveSeasons } from './seasons';
import type { AuthoredTemplate, CatalogEntry, TemplateGroup, TemplateLaunchRequest, TemplateVariant } from './types';
import { templateGroups } from './types';

/**
 * FLUX-authored project templates. Scenes and thumbnails go to
 * `packages/core/src/web/assets/assets/project-templates/`, served as `assets/project-templates/...`;
 * `catalog.spec.ts` fails the build for a draft, a missing file, a duplicate id, an unsupported
 * operation, a size that is not the measured one or changed bytes. The FLUX picks (generated from
 * the FLUX Design Market files, docs/prd/project-templates.md "FLUX picks") ship `unverified`.
 */
export const projectTemplates: AuthoredTemplate[] = [...fluxPicks];

// Reuse the smaller Beambox II layout and its checksum. Only the receiver adapts the
// verified scene to HEXA RF. Never inherit a QA approval for another machine.
const catalogVariants = ({ variants }: AuthoredTemplate): TemplateVariant[] => {
  const source = variants.find((v) => v.workarea === 'fbb2' && v.id === 'beambox-ii' && v.status === 'unverified');

  if (!source || variants.some((v) => v.workarea === 'fhx2rf')) return variants;

  return [...variants, { ...source, id: 'hexa-rf', workarea: 'fhx2rf' }];
};

/**
 * Whether variants without a QA sign-off record are listed. The FLUX picks are FLUX's own projects with
 * their tested settings and are listed without any warning (PRD decision 7); set false to list approved
 * variants only.
 */
export const SHOW_UNVERIFIED_TEMPLATES = true;

const isListed = (variant: TemplateVariant) =>
  variant.status === 'approved' || (SHOW_UNVERIFIED_TEMPLATES && variant.status === 'unverified');

/** The models the filter offers: Beam Studio's model list, including models without an item */
export const getCatalogModels = (): WorkAreaModel[] =>
  workareaOptions
    .map(({ value }) => value)
    // annotated variants (Promark Safe+) share their base model's work area
    .filter((value): value is WorkAreaModel => workAreaSet.has(value as WorkAreaModel));

export const getExampleEntry = (exampleKey: ExampleFileKey, workarea: WorkAreaModel): CatalogEntry => ({
  exampleKey,
  key: `example:${exampleKey}:${workarea}`,
  kind: 'machine-example',
  workarea,
});

export const getTemplateEntry = (item: AuthoredTemplate, variant: TemplateVariant): CatalogEntry => ({
  item,
  key: `template:${item.id}:${variant.id}`,
  kind: 'template',
  variant,
  workarea: variant.workarea,
});

export interface CatalogSection {
  entries: CatalogEntry[];
  group: TemplateGroup;
}

export interface CatalogView {
  /** The model's starter example, as on the welcome page; probes, print and colour tests never */
  examples: CatalogEntry[];
  /** Grouped templates, in section order: the in-season row first; empty sections left out */
  sections: CatalogSection[];
  /** Listed authored variants for exactly this model that belong to no section */
  templates: CatalogEntry[];
}

/** Every template entry of a view, sections first, in the order they are shown */
export const getViewEntries = (view: CatalogView): CatalogEntry[] => [
  ...view.sections.flatMap(({ entries }) => entries),
  ...view.templates,
  ...view.examples,
];

const byRank = (a: CatalogEntry, b: CatalogEntry) =>
  (a.kind === 'template' ? (a.variant.rank ?? Infinity) : Infinity) -
  (b.kind === 'template' ? (b.variant.rank ?? Infinity) : Infinity);

export const getCatalogView = (
  model: undefined | WorkAreaModel,
  templates: AuthoredTemplate[] = projectTemplates,
  date: Date = new Date(),
): CatalogView => {
  if (!model) return { examples: [], sections: [], templates: [] };

  const exampleKey = getStarterExampleKey(model);
  const seasons = getActiveSeasons(date);
  const entries = templates.flatMap((item) =>
    catalogVariants(item)
      .filter((variant) => isListed(variant) && variant.workarea === model)
      // a seasonal project is listed only around its date
      .filter(() => item.group !== 'seasonal' || (item.season !== undefined && seasons.includes(item.season)))
      .map((variant) => getTemplateEntry(item, variant)),
  );
  const groupOf = (entry: CatalogEntry) => (entry.kind === 'template' ? entry.item.group : undefined);

  return {
    examples: exampleKey ? [getExampleEntry(exampleKey, model)] : [],
    sections: templateGroups
      .map((group) => ({ entries: entries.filter((entry) => groupOf(entry) === group).sort(byRank), group }))
      .filter(({ entries: sectionEntries }) => sectionEntries.length > 0),
    templates: entries.filter((entry) => !groupOf(entry)).sort(byRank),
  };
};

export const toLaunchRequest = (entry: CatalogEntry): TemplateLaunchRequest =>
  entry.kind === 'machine-example'
    ? { exampleKey: entry.exampleKey, kind: 'machine-example', workarea: entry.workarea }
    : { id: entry.item.id, kind: 'template', revision: entry.item.revision, variantId: entry.variant.id };

/**
 * Finds what a launch request asks for in this copy of the catalog. Unknown, retired or
 * no-longer-eligible requests resolve to null: the destination fails closed instead of guessing.
 */
export const resolveLaunchRequest = (
  request: unknown,
  templates: AuthoredTemplate[] = projectTemplates,
): CatalogEntry | null => {
  if (!request || typeof request !== 'object') return null;

  const req = request as Partial<Record<string, unknown>>;

  if (req.kind === 'machine-example') {
    const { exampleKey, workarea } = req;

    if (typeof workarea !== 'string' || !workAreaSet.has(workarea as WorkAreaModel)) return null;

    // only the model's own starter: the example map also holds probes and test files
    const starter = getStarterExampleKey(workarea as WorkAreaModel);

    return starter && starter === exampleKey ? getExampleEntry(starter, workarea as WorkAreaModel) : null;
  }

  if (req.kind === 'template') {
    const item = templates.find(({ id }) => id === req.id);
    const variant = item && catalogVariants(item).find((v) => v.id === req.variantId && isListed(v));

    if (!item || !variant || item.revision !== req.revision) return null;

    return getTemplateEntry(item, variant);
  }

  return null;
};

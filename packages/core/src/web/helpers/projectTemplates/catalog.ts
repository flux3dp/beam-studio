import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { workareaOptions, workAreaSet } from '@core/app/constants/workarea-constants';
import { getStarterExampleKey } from '@core/helpers/menubar/exampleFiles';
import type { ExampleFileKey } from '@core/helpers/menubar/exampleList';

import type { AuthoredTemplate, CatalogEntry, TemplateLaunchRequest, TemplateVariant } from './types';

/**
 * FLUX-authored project templates. Empty until a variant has artwork rights and a machine QA
 * sign-off for its model, module and stock (docs/prd/project-templates.md, rollout step 2).
 * Scenes and thumbnails go to `packages/core/src/web/assets/assets/project-templates/`, served as
 * `assets/project-templates/...`; `catalog.spec.ts` fails the build for a draft, a missing file,
 * a duplicate id, an unsupported operation, a size that is not the measured one or changed bytes.
 */
export const projectTemplates: AuthoredTemplate[] = [];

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

export interface CatalogView {
  /** The model's starter example, as on the welcome page; probes, print and colour tests never */
  examples: CatalogEntry[];
  /** Approved authored variants for exactly this model */
  templates: CatalogEntry[];
}

export const getCatalogView = (
  model: undefined | WorkAreaModel,
  templates: AuthoredTemplate[] = projectTemplates,
): CatalogView => {
  if (!model) return { examples: [], templates: [] };

  const exampleKey = getStarterExampleKey(model);

  return {
    examples: exampleKey ? [getExampleEntry(exampleKey, model)] : [],
    templates: templates.flatMap((item) =>
      item.variants
        .filter((variant) => variant.status === 'approved' && variant.workarea === model)
        .map((variant) => getTemplateEntry(item, variant)),
    ),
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
    const variant = item?.variants.find(({ id, status }) => id === req.variantId && status === 'approved');

    if (!item || !variant || item.revision !== req.revision) return null;

    return getTemplateEntry(item, variant);
  }

  return null;
};

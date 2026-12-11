import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import type { ExampleFileKey } from '@core/helpers/menubar/exampleList';

/** Layer operations a template may declare. Anything else fails the catalog check. */
export const templateOperations = ['engrave', 'score', 'cut'] as const;
export type TemplateOperation = (typeof templateOperations)[number];

/** Stock keys with a label in `project_templates.stocks` and `project_templates.stock_names` */
export const templateStocks = [
  'plywood',
  'mdf',
  'acrylic',
  'cardboard',
  'paper',
  'leather',
  'fabric',
  'glass',
  'slate',
  'stainless_steel',
  'rubber',
  'cork',
] as const;
export type TemplateStock = (typeof templateStocks)[number];

/** Sections of the catalog, in the order they are shown (the in-season row first) */
export const templateGroups = [
  'seasonal',
  'quick_start',
  'layered_art',
  'decor_light',
  'lighting',
  'home_storage',
  'toys_games',
  'accessories',
  'learning',
] as const;
export type TemplateGroup = (typeof templateGroups)[number];

/** Occasions of the seasonal row; `seasons.ts` says when each is shown */
export const templateSeasons = [
  'lunar_new_year',
  'valentine',
  'mothers_day',
  'summer',
  'halloween',
  'thanksgiving',
  'christmas',
] as const;
export type TemplateSeason = (typeof templateSeasons)[number];

/**
 * Machine QA's record for one variant. Tied to the scene checksum: changing the bytes after the
 * sign-off leaves the old record pointing at other bytes, and the catalog check fails.
 * Internal only, never shown to customers.
 */
export interface TemplateSignOff {
  /** sha-256 (hex) of the scene bytes the sample was cut from */
  checksum: string;
  /** ISO date of the sign-off */
  date: string;
  /** Finished sample, measured */
  measuredHeightMm: number;
  measuredWidthMm: number;
  /** Laser module or head the sample was made with, e.g. `10w-diode` */
  module: string;
  /** The team or role that signed off — never a personal e-mail address */
  qa: string;
  stock: TemplateStock;
  thicknessMm: number;
}

/** One model / module / material combination of an authored template */
export interface TemplateVariant {
  /** sha-256 (hex) of the scene as imported: of a `.bvg.gz` scene, its inflated bytes */
  checksum: string;
  id: string;
  /** Layer names in the scene and what each does, in execution order */
  layers: Array<{ name: string; operation: TemplateOperation }>;
  /** Position among the model's templates of the same section, lowest first */
  rank?: number;
  /**
   * Path of the scene (.bvg, .bvg.gz or .beam) in the shared assets, e.g.
   * `assets/project-templates/leaf-bookmark-beamo.bvg`
   */
  scene: string;
  /** Sheets of stock the scene is laid out on, one canvas each; omitted means one */
  sheets?: number;
  signOff?: TemplateSignOff;
  /**
   * `approved`: QA cut it and signed off. `unverified`: a FLUX pick whose layer settings come from
   * Beam Studio's material presets and were not cut yet — shown with that warning while
   * `SHOW_UNVERIFIED_TEMPLATES` allows it. A draft never ships.
   */
  status: 'approved' | 'draft' | 'unverified';
  workarea: WorkAreaModel;
}

/**
 * A FLUX-authored project. An approved variant has tested settings; the FLUX picks (`fluxPicks.ts`)
 * ship unverified, with preset settings (see the PRD).
 */
export interface AuthoredTemplate {
  /** Who maintains the file, and where the artwork comes from and may be reused */
  content: { maintainer: string; provenance: string };
  /** Section of the catalog; ungrouped templates are listed under "Project templates" */
  group?: TemplateGroup;
  /** Finished geometry bounds, or the largest part's when `sizeOf` says so */
  heightMm: number;
  id: string;
  kind: 'template';
  /** Ordered layer operations, as listed on the card */
  operations: TemplateOperation[];
  /** Further stocks the project uses besides `stock` (a lid of acrylic on a plywood box) */
  otherStocks?: TemplateStock[];
  /** Key of `project_templates.pitches`: one line under the title, what you get */
  pitchKey?: string;
  /** Raised with every change of a scene; a launch request for another revision fails closed */
  revision: number;
  /** The occasion of a `seasonal` template: it is shown only around that date */
  season?: TemplateSeason;
  /** `largest-part`: a project of several pieces, whose size fields give its largest piece */
  sizeOf?: 'finished' | 'largest-part';
  stock: TemplateStock;
  thicknessMm: number;
  /** Static preview in the shared assets (a photo of the finished project), at most 100 KiB */
  thumbnail: string;
  /** Key of `project_templates.items` */
  titleKey: string;
  variants: TemplateVariant[];
  widthMm: number;
}

/** What a card stands for: an existing machine example, or one variant of an authored template */
export type CatalogEntry =
  | { exampleKey: ExampleFileKey; key: string; kind: 'machine-example'; workarea: WorkAreaModel }
  | { item: AuthoredTemplate; key: string; kind: 'template'; variant: TemplateVariant; workarea: WorkAreaModel };

/**
 * What travels from the catalog to the editor that opens the project: ids only, never bytes or
 * URLs. The destination resolves it against its own catalog again and fails closed.
 */
export type TemplateLaunchRequest =
  | { exampleKey: string; kind: 'machine-example'; workarea: string }
  | { id: string; kind: 'template'; revision: number; variantId: string };

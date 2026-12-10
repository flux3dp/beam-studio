import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import type { ExampleFileKey } from '@core/helpers/menubar/exampleList';

/** Layer operations a template may declare. Anything else fails the catalog check. */
export const templateOperations = ['engrave', 'cut'] as const;
export type TemplateOperation = (typeof templateOperations)[number];

/** Stock keys with a label in `project_templates.stocks` */
export const templateStocks = ['plywood'] as const;
export type TemplateStock = (typeof templateStocks)[number];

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
  /** sha-256 (hex) of the scene bytes */
  checksum: string;
  id: string;
  /** Layer names in the scene and what each does, in execution order */
  layers: Array<{ name: string; operation: TemplateOperation }>;
  /** Path of the scene (.bvg or .beam) in the shared assets, e.g. `assets/project-templates/leaf-bookmark-beamo.bvg` */
  scene: string;
  signOff?: TemplateSignOff;
  /** Only approved variants ship; a draft fails the catalog check */
  status: 'approved' | 'draft';
  workarea: WorkAreaModel;
}

/** A FLUX-authored project with tested settings. The catalog ships none yet (see the PRD). */
export interface AuthoredTemplate {
  /** Who maintains the file, and where the artwork comes from and may be reused */
  content: { maintainer: string; provenance: string };
  /** Finished geometry bounds */
  heightMm: number;
  id: string;
  kind: 'template';
  /** Ordered layer operations, as listed on the card */
  operations: TemplateOperation[];
  /** Raised with every change of a scene; a launch request for another revision fails closed */
  revision: number;
  stock: TemplateStock;
  thicknessMm: number;
  /** Static preview in the shared assets, at most 100 KiB */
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

import type { RecipeBuild, TextInk } from '../../dialogs/RecipeGenerator/types';

type Digit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type ProjectId =
  | 'G50'
  | 'G51'
  | 'G52'
  | 'G53'
  | 'G54'
  | 'G55'
  | 'G56'
  | Exclude<`G${0 | 1 | 2 | 3 | 4}${Digit}`, 'G00'>;

export type Copy = readonly [en: string, zhTW: string];

export type Values = Record<string, number>;
export type Check = (values: Values) => undefined | { key: string; message: Copy };

export interface NumberField {
  /** An option stores its stable index in the same draft as numeric inputs. */
  choices?: Copy[];
  initial: number;
  key: string;
  label: Copy;
  max: number;
  min: number;
  step?: number;
  /** Defaults to mm with 0.1 steps. count accepts integers only. */
  unit?: '°' | 'count' | 'mm';
  /** References only earlier fields, so hidden controls cannot influence later controls. */
  visible?: (values: Values) => boolean;
}

export interface Project {
  check?: Check;
  /** One short description of the outcome for discovery. */
  description: Copy;
  /** A measured result or a fit hint for the current configuration. */
  feedback?: (values: Values) => Copy | undefined;
  fields: NumberField[];
  id: ProjectId;
  /** Assembly steps, evaluated only with validated measurements. */
  instructions?: (values: Values) => Copy[];
  keywords: string;
  name: Copy;
  /** Numerals on technical tools use a fixed bundled face even without text input. */
  numbered?: boolean;
  presets?: Array<{ label: Copy; values: Values }>;
  /** Suggested dimensions keyed by style index. Preserve measurements the user has overridden. */
  styleSizes?: Values[];
  text?: { initial: string; label: Copy; maxChars?: number; maxLines?: number; optional?: boolean };
  /** Construction or use tip in the editor. */
  tip: Copy;
  /** Keep the catalog name stable while naming exported layers for the active variant. */
  variantName?: (values: Values) => Copy | undefined;
}

export interface WorkareaMm {
  height: number;
  width: number;
}

export interface ProjectInput {
  /** Trimmed, non-empty lines. Empty array on projects with no text. */
  lines: string[];
  /** Get a detached path string in font units. Available on text and numbered projects. */
  outline: (text: string) => TextInk;
  values: Record<string, number>;
  /** Absent for catalog samples. Never scale the physical dimensions to fit. */
  workarea?: WorkareaMm;
}

export type Plan = Omit<RecipeBuild, 'font'>;

/** Called synchronously inside withPaperProject, numeric/text ranges already validated. Return null for impossible combinations. */
export type Builder = (input: ProjectInput) => null | Plan;

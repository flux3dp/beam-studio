import i18n from '@core/helpers/i18n';

import { buildCoasterGeometry } from './builders/buildCoaster';
import { buildNameplateGeometry } from './builders/buildNameplate';
import { isValidTextLine } from './builders/text';
import { COASTER, LIMITS, NAMEPLATE } from './constants';
import type {
  Dimensions,
  FieldIssue,
  GeometryResult,
  IssueMap,
  ParseResult,
  RecipeForms,
  RecipeId,
  RecipeValues,
  TextInk,
} from './types';

const NUMBER = /^(\d+(?:[.,]\d*)?|[.,]\d+)$/;

/** Reads a size typed in mm: a number with at most one decimal place, inside [min, max] */
export const parseMm = (input: string, { max, min }: { max: number; min: number }): FieldIssue | number => {
  const trimmed = input.trim();

  if (!NUMBER.test(trimmed)) return { code: 'range', max, min };

  const normalized = trimmed.replace(',', '.');

  if ((normalized.split('.')[1] ?? '').length > 1) return { code: 'decimal' };

  const value = Number(normalized);

  return value >= min && value <= max ? value : { code: 'range', max, min };
};

const TEXT_FORMAT: FieldIssue = { code: 'text_format' };

interface RecipeDefinition<R extends RecipeId> {
  /** Outlines and contours for valid values; the text path data is null when there is no text */
  build: (values: RecipeValues[R], textPathData: null | TextInk) => GeometryResult;
  /** The factory defaults; a new object each call, so nobody can change them */
  getDefaults: () => RecipeForms[R];
  /** Physical size of the design from the form, when its numbers are valid */
  getDimensions: (form: RecipeForms[R]) => Dimensions | null;
  parse: (form: RecipeForms[R]) => ParseResult<RecipeValues[R]>;
}

const finish = <V>(issues: IssueMap, values: () => V): ParseResult<V> =>
  Object.keys(issues).length > 0 ? { issues, ok: false } : { ok: true, values: values() };

const coaster: RecipeDefinition<'coaster'> = {
  build: (values, textPathData) => buildCoasterGeometry(values, textPathData),
  getDefaults: () => ({ font: null, motif: 'leaf', shape: 'circle', size: String(COASTER.defaultSizeMm), text: '' }),
  getDimensions: ({ size }) => {
    const sizeMm = parseMm(size, LIMITS.coaster.size);

    return typeof sizeMm === 'number' ? { heightMm: sizeMm, widthMm: sizeMm } : null;
  },
  parse: (form) => {
    const sizeMm = parseMm(form.size, LIMITS.coaster.size);
    const issues: IssueMap = {};

    if (typeof sizeMm !== 'number') issues.size = sizeMm;

    if (!isValidTextLine(form.text)) issues.text = TEXT_FORMAT;

    return finish(issues, () => ({
      font: form.font,
      motif: form.motif,
      shape: form.shape,
      sizeMm: sizeMm as number,
      text: form.text.trim(),
    }));
  },
};

const nameplate: RecipeDefinition<'nameplate'> = {
  build: (values, textPathData) => buildNameplateGeometry(values, textPathData ?? ''),
  getDefaults: () => ({
    font: null,
    height: String(NAMEPLATE.defaultHeightMm),
    holes: 'none',
    text: i18n.lang.recipe_generator.nameplate.sample_text,
    width: String(NAMEPLATE.defaultWidthMm),
  }),
  getDimensions: ({ height, width }) => {
    const heightMm = parseMm(height, LIMITS.nameplate.height);
    const widthMm = parseMm(width, LIMITS.nameplate.width);

    return typeof heightMm === 'number' && typeof widthMm === 'number' ? { heightMm, widthMm } : null;
  },
  parse: (form) => {
    const widthMm = parseMm(form.width, LIMITS.nameplate.width);
    const heightMm = parseMm(form.height, LIMITS.nameplate.height);
    const issues: IssueMap = {};

    if (typeof widthMm !== 'number') issues.width = widthMm;

    if (typeof heightMm !== 'number') issues.height = heightMm;

    if (!form.text.trim()) issues.text = { code: 'required' };
    else if (!isValidTextLine(form.text)) issues.text = TEXT_FORMAT;

    return finish(issues, () => ({
      font: form.font,
      heightMm: heightMm as number,
      holes: form.holes,
      text: form.text.trim(),
      widthMm: widthMm as number,
    }));
  },
};

export const RECIPES: { [R in RecipeId]: RecipeDefinition<R> } = { coaster, nameplate };

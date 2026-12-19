import { countGraphemes } from '../../dialogs/RecipeGenerator/builders/text';
import type { FontRef } from '../../dialogs/RecipeGenerator/types';

import type { NumberField, Project } from './types';

export interface Form {
  dimensions: Record<string, string>;
  font: FontRef | null;
  overrides?: string[];
  text: string;
}

export const defaultForm = (project: Project): Form => ({
  dimensions: Object.fromEntries(project.fields.map(({ initial, key }) => [key, String(initial)])),
  font: project.text ? { family: 'Montserrat', postscriptName: 'Montserrat-Medium' } : null,
  ...(project.styleSizes && { overrides: [] }),
  text: project.text?.initial ?? '',
});

export const stepOf = (field: NumberField) => field.step ?? (field.unit === 'count' ? 1 : 0.1);

export const sourceLines = (text: string) => text.split(/\r\n?|[\n\u2028\u2029]/);

export const parse = (project: Project, form: Form) => {
  const values: Record<string, number> = {};
  const invalid = new Set<string>();

  for (const field of project.fields) {
    if (field.visible && !field.visible(values)) {
      values[field.key] = field.initial;
      continue;
    }

    const raw = (form.dimensions[field.key] ?? String(field.initial)).trim().replace(',', '.');
    const value = Number(raw);
    const ticks = (value - field.min) / stepOf(field);

    if (
      !/^-?(?:\d+\.?\d*|\.\d+)$/.test(raw) ||
      value < field.min ||
      value > field.max ||
      Math.abs(ticks - Math.round(ticks)) > 1e-6
    ) {
      invalid.add(field.key);
    }

    values[field.key] = value;
  }

  const issue = invalid.size ? undefined : project.check?.(values);

  if (issue) invalid.add(issue.key);

  const lines = sourceLines(form.text)
    .map((line) => line.trim())
    .filter(Boolean);
  const maxChars = project.text?.maxChars ?? 40;
  const maxLines = project.text?.maxLines ?? 1;

  if (
    project.text &&
    (lines.length < (project.text.optional ? 0 : project.id === 'G02' ? 2 : 1) ||
      lines.length > maxLines ||
      lines.some((line) => line.length > maxChars * 16 || countGraphemes(line) > maxChars))
  ) {
    invalid.add('text');
  }

  return { invalid, issue, lines, maxChars, maxLines, values };
};

export function selectStyle(project: Project, form: Form, field: NumberField, next: string, restore = false) {
  const dimensions = { ...form.dimensions, [field.key]: next };
  const before = project.styleSizes?.[Number(form.dimensions[field.key])];
  const after = project.styleSizes?.[Number(next)];

  if (before && after) {
    for (const [key, value] of Object.entries(after)) {
      if (restore || (!form.overrides?.includes(key) && Number(dimensions[key]?.replace(',', '.')) === before[key])) {
        dimensions[key] = String(value);
      }
    }
  }

  return dimensions;
}

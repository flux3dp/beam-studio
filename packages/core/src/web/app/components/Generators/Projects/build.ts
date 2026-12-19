import { getFontObj } from '@core/app/actions/beambox/font-funcs';
import { getBundledFont } from '@core/helpers/fonts/bundledFonts';

import { getDefaultFontRef, loadFont, resolvedFont } from '../../dialogs/RecipeGenerator/builders/buildRecipe';
import { withPaperProject } from '../../dialogs/RecipeGenerator/builders/geometry';
import { getMissingCharacters, outlineText } from '../../dialogs/RecipeGenerator/builders/text';
import type { FieldIssue, RecipeBuild } from '../../dialogs/RecipeGenerator/types';

import { builders as decorCraft } from './DecorCraft/builders';
import { defaultForm, parse } from './form';
import type { Form } from './form';
import { builders as keepsakes } from './Keepsakes/builders';
import { builders as learningDesk } from './LearningDesk/builders';
import { builders as lettering } from './Lettering/builders';
import { builders as market } from './Market/builders';
import { build as cartons } from './Models/cartons/build';
import { build as houses } from './Models/houses/build';
import { build as organizer } from './Models/organizer/build';
import { build as vehicles } from './Models/vehicles/build';
import type { Project, ProjectId, WorkareaMm } from './types';
import { builders as workshop } from './Workshop/builders';

const builders = {
  ...lettering,
  ...keepsakes,
  ...workshop,
  ...decorCraft,
  ...market,
  ...learningDesk,
  G53: organizer,
  G54: cartons,
  G55: vehicles,
  G56: houses,
};

export type Outcome = { build: RecipeBuild } | { error: 'failed' | 'fit' | 'invalid' } | { fontIssue: FieldIssue };

export async function buildProject(project: Project, form: Form, workarea?: WorkareaMm): Promise<Outcome> {
  const { invalid, lines, values } = parse(project, form);

  if (invalid.size) return { error: 'invalid' };

  const builder = builders[project.id];

  if (!builder) throw new Error(`Unknown project ${project.id}`);

  const font = project.numbered
    ? { family: 'Montserrat', postscriptName: 'Montserrat-Medium' }
    : project.text && lines.length
      ? (form.font ?? getDefaultFontRef())
      : null;
  const bundled = font && getBundledFont(font.postscriptName);
  const face = bundled ? await getFontObj(bundled) : font && (await loadFont(font));

  if (font && !face) return { fontIssue: { code: 'font_unavailable' } };

  if (face) {
    const characters = getMissingCharacters(face, lines.join('') + (project.id === 'G13' ? '0123456789' : ''));

    if (characters.length) return { fontIssue: { characters, code: 'missing_glyphs' } };
  }

  const plan = withPaperProject(() =>
    builder({
      lines,
      outline: (text) => {
        if (!face) throw new Error('No font for lettering');

        return { d: outlineText(face, text), em: face.unitsPerEm, text };
      },
      values,
      workarea,
    }),
  );

  if (!plan) return { error: 'fit' };

  if (
    ![plan.widthMm, plan.heightMm].every((v) => Number.isFinite(v) && v > 0) ||
    !plan.cut.length ||
    [...plan.cut, ...plan.engrave, ...(plan.score?.paths ?? [])].some((d) => !d || /NaN|Infinity/.test(d))
  ) {
    return { error: 'failed' };
  }

  const faceRef = bundled
    ? { family: bundled.family, italic: bundled.italic, postscriptName: bundled.postscriptName, weight: bundled.weight }
    : font && resolvedFont(font);

  return { build: { ...plan, font: faceRef } };
}

// Only default examples enter this cache, never text the user typed. Failed font loads can be retried.
const samples = new Map<ProjectId, Promise<Outcome>>();

export function getSample(project: Project): Promise<Outcome> {
  const existing = samples.get(project.id);

  if (existing) return existing;

  const result = buildProject(project, defaultForm(project));

  samples.set(project.id, result);
  result.then(
    (outcome) => {
      if (!('build' in outcome)) samples.delete(project.id);
    },
    () => samples.delete(project.id),
  );

  return result;
}

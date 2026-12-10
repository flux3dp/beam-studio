import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import type { ILang } from '@core/interfaces/ILang';

import type { FieldIssue } from '../types';

/** The sentence shown beside a field for one of its problems */
export const getIssueMessage = (issue: FieldIssue, t: ILang['recipe_generator']): string =>
  match(issue)
    .with({ code: 'decimal' }, () => t.errors.decimal)
    .with({ code: 'font_unavailable' }, () => t.errors.font_unavailable)
    .with({ code: 'missing_glyphs' }, () => t.errors.missing_glyphs)
    .with({ code: 'range' }, ({ max, min }) => sprintf(t.errors.range, min, max))
    .with({ code: 'required' }, () => t.errors.required)
    .with({ code: 'text_format' }, () => t.errors.text_format)
    .with({ code: 'too_small' }, () => t.errors.too_small)
    .exhaustive();

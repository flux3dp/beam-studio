import { sprintf } from 'sprintf-js';

import en from '@core/app/lang/en';
import type { ILang } from '@core/interfaces/ILang';

import type { SupportEvent } from '../error/supportEvent';

import { getGuide, type TroubleshootingGuide } from './guides';
import { guideText, guideUI } from './guideText';

export interface Answer {
  choice: number;
  id: string;
  values: string[];
}

export interface GuideProgress {
  answers: Answer[];
  // A changed question or ordering must never silently reinterpret old answers.
  revision: number;
  unsure: boolean;
  values: string[];
}

export function startProgress(flow: TroubleshootingGuide): GuideProgress {
  const key = flow.source + JSON.stringify(flow.readings ?? {});
  let revision = 0;

  for (let i = 0; i < key.length; i++) revision = (Math.imul(revision, 31) + key.charCodeAt(i)) | 0;

  return { answers: [], revision, unsure: false, values: [] };
}

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const readingPattern = /^-?\d{1,6}(?:[.,]\d{1,4})?$/;

function validReadings(values: unknown, guide: TroubleshootingGuide, id: string): boolean {
  return (
    Array.isArray(values) &&
    values.length <= (guide.readings?.[id]?.length ?? 0) &&
    values.every((v) => typeof v === 'string' && (!v || readingPattern.test(v)))
  );
}

// Only bounded numeric readings, node identifiers and choice indices may leave
// the guide. Rebuild all text from the installed definitions, including on copy.
export function validProgress(value: unknown, guide: TroubleshootingGuide): value is GuideProgress {
  if (
    !plain(value) ||
    Object.keys(value).length !== 4 ||
    value.revision !== startProgress(guide).revision ||
    typeof value.unsure !== 'boolean' ||
    !Array.isArray(value.answers) ||
    value.answers.length >= guide.nodes.size
  ) {
    return false;
  }

  let current = guide.start;

  for (const answer of value.answers) {
    if (
      !plain(answer) ||
      Object.keys(answer).length !== 3 ||
      answer.id !== current.id ||
      typeof answer.choice !== 'number' ||
      !Number.isInteger(answer.choice) ||
      !validReadings(answer.values, guide, current.id)
    ) {
      return false;
    }

    const choice = current.choices[answer.choice];

    if (!choice) return false;

    current = guide.nodes.get(choice.to)!;
  }

  return (
    (!value.unsure || (current.id !== 'safety' && current.choices.length > 0)) &&
    validReadings(value.values, guide, current.id)
  );
}

export function validChecks(checks: unknown, event: Pick<SupportEvent, 'issues' | 'model'>): boolean {
  return (
    plain(checks) &&
    Object.entries(checks).every(([key, value]) => {
      const code = Number(key);
      const flow = getGuide(event.model, code);

      return (
        !!flow &&
        String(code) === key &&
        event.issues.some((issue) => issue.code === code) &&
        validProgress(value, flow)
      );
    })
  );
}

export function stepAt(flow: TroubleshootingGuide, answers: Answer[]) {
  const last = answers.at(-1);

  return last ? flow.nodes.get(flow.nodes.get(last.id)!.choices[last.choice].to)! : flow.start;
}

export function reportChecks(event: SupportEvent, lang: ILang = en): string[] {
  const ui = guideUI(lang);
  const translate = (source: string) => guideText(source, lang);
  const lines: string[] = [];

  for (const [key, progress] of Object.entries(event.checks ?? {})) {
    const flow = getGuide(event.model, Number(key));

    if (!flow || !validProgress(progress, flow)) continue;

    const readings = (id: string, values: string[]) =>
      (flow.readings?.[id] ?? []).map((label, i) => translate(label) + ': ' + (values[i] || ui.no_reading));

    lines.push(sprintf(ui.report, Number(key)));
    for (const { choice, id, values } of progress.answers) {
      const step = flow.nodes.get(id)!;

      lines.push(translate(step.title) + ' → ' + translate(step.choices[choice].label), ...readings(id, values));
    }

    const current = stepAt(flow, progress.answers);

    lines.push(
      translate(current.title) + (progress.unsure ? ' → ' + ui.unable : ''),
      ...readings(current.id, progress.values),
    );
  }

  return lines;
}

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import en from '@core/app/lang/en';
import zhTW from '@core/app/lang/zh-tw';
import type { IAlert } from '@core/interfaces/IAlert';
import type { ILang } from '@core/interfaces/ILang';

import { type GuideProgress, reportChecks, validChecks } from '../troubleshooting/progress';

import { extractSupportCode } from './formatSupportMessage';
import { describeIssue, identifyIssues, isIssueKey, type Issue } from './supportMessages';

export const models: Record<WorkAreaModel, string> = {
  ado1: 'Ador',
  fbb1b: 'Beambox',
  fbb1p: 'Beambox Pro',
  fbb2: 'Beambox II',
  fbg1: 'BeamGo',
  fbm1: 'beamo',
  fbm2: 'beamo II',
  fhexa1: 'HEXA',
  fhx2rf: 'HEXA RF',
  flv1: 'Lazervida',
  fpm1: 'Promark',
  fuv1: 'Miro UV',
};

export interface SupportEvent {
  captured?: number;
  checks?: Record<number, GuideProgress>;
  detail?: string;
  issues: Issue[];
  model?: WorkAreaModel;
  network?: boolean;
  status?: number;
  time: number;
  total?: number;
  usb?: boolean;
}

const validDetail = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^(?:DISCONNECTED|(?:TASK_ERROR_)?TIMEOUT|ALARM(?:_A\d{1,3})?|L_UNKNOWN_ERROR|RESOURCE_BUSY|OPERATION_ERROR|NOT_READY|FATAL|BUSY)$/.test(
    value,
  );

const count = (n: unknown) => (typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : undefined);
const validModel = (model: unknown): model is WorkAreaModel =>
  typeof model === 'string' && Object.hasOwn(models, model);

export function captureEvent(
  { cameraProgress, caption, device, machineStatus, message, receiptKind, technicalDetail }: IAlert,
  lang: ILang,
  currentModel?: () => string,
): SupportEvent | undefined {
  const text = extractSupportCode(message) ? message : caption;
  const first = extractSupportCode(text);

  if (!first || typeof text !== 'string') return;

  // Two localizations can use the same words for different dispatch outcomes.
  const issues =
    first.code === 830 && receiptKind && isIssueKey(receiptKind, first.code)
      ? [{ code: first.code, key: receiptKind }]
      : identifyIssues(text, lang);

  if (!issues.length) return;

  // Even if firmware reported another sensor first, address a possible fire first.
  const fire = issues.findIndex(({ code }) => code === 912);

  if (fire > 0) issues.unshift(...issues.splice(fire, 1));

  const model =
    device?.model ??
    (first.code >= 900 || [401, 402, 803, 804, 815, 816, 844, 845].includes(first.code) ? currentModel?.() : undefined);

  const usb = device?.source === 'h2h' || model === 'fpm1' || model === 'fbg1';

  return {
    captured: count(cameraProgress?.captured),
    detail: first.code === 830 && validDetail(technicalDetail) ? technicalDetail : undefined,
    issues,
    model: validModel(model) ? model : undefined,
    network: !usb && device?.source === 'lan',
    status: Number.isSafeInteger(machineStatus) ? machineStatus : undefined,
    time: Date.now(),
    total: count(cameraProgress?.total),
    usb,
  };
}

// Check the exact shape before saving as well as after reading untrusted JSON.
// A structurally compatible object can still contain a device, raw message or path.
const fields = ['captured', 'checks', 'detail', 'issues', 'model', 'network', 'status', 'time', 'total', 'usb'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const validIssue = (issue: unknown): issue is Issue =>
  isRecord(issue) &&
  Object.keys(issue).every((key) => key === 'code' || key === 'key') &&
  typeof issue.code === 'number' &&
  Number.isInteger(issue.code) &&
  !!extractSupportCode('#' + issue.code) &&
  (issue.key === undefined || isIssueKey(issue.key, issue.code));

export const validEvent = (event: unknown): event is SupportEvent =>
  isRecord(event) &&
  Object.keys(event).every((key) => fields.includes(key)) &&
  typeof event.time === 'number' &&
  Number.isSafeInteger(event.time) &&
  event.time > 0 &&
  event.time < 8640000000000000 &&
  Array.isArray(event.issues) &&
  event.issues.length > 0 &&
  event.issues.every(validIssue) &&
  (event.model === undefined || validModel(event.model)) &&
  (event.status === undefined || Number.isSafeInteger(event.status)) &&
  (event.detail === undefined || (event.issues[0].code === 830 && validDetail(event.detail))) &&
  (event.usb === undefined || typeof event.usb === 'boolean') &&
  (event.network === undefined || typeof event.network === 'boolean') &&
  !(event.usb && event.network) &&
  count(event.captured) === event.captured &&
  count(event.total) === event.total &&
  (event.checks === undefined || validChecks(event.checks, { issues: event.issues, model: event.model }));

export function receiptRows({ issues }: SupportEvent, { recent_errors: t }: ILang): string[] {
  const key = issues[0].key;

  if (key === 'upload_unconfirmed') return [t.unconfirmed, t.upload_unconfirmed];

  if (key === 'start_unknown' || key === 'start_rejected') return [t.uploaded, t[key]];

  return [];
}

export function eventFacts(event: SupportEvent, lang: ILang): string[] {
  const { captured, detail, model, status, total, usb } = event;
  const facts: string[] = [];

  if (model) facts.push(models[model]);

  if (usb) facts.push(lang.topbar.menu.log.usb);

  if (event.network) facts.push(lang.recent_errors.guide_ui?.network ?? lang.topbar.menu.log.network);

  if (status !== undefined) {
    const label = lang.machine_status[status as keyof typeof lang.machine_status] ?? lang.machine_status.UNKNOWN;

    facts.push(`${label} (${status})`);
  }

  if (captured !== undefined) {
    facts.push(`${lang.support.camera_check.captured} ${captured}${total ? '/' + total : ''}`);
  }

  if (detail) facts.push(detail);

  return facts;
}

export function supportText(event: SupportEvent, locale: ILang = en) {
  const lang = locale === zhTW ? zhTW : en;
  const errors = event.issues.map((issue) => {
    const { title } = describeIssue(issue, lang, event.model);

    return ['#' + issue.code, title].filter(Boolean).join(' ');
  });
  const receipt = receiptRows(event, lang);
  const subject = ['Beam Studio', ...errors, ...receipt].join(' · ');
  const body = [
    'Beam Studio',
    ...errors,
    ...receipt,
    ...eventFacts(event, lang),
    new Date(event.time).toISOString(),
    ...reportChecks(event, lang),
  ].join('\n');

  return { body, subject };
}

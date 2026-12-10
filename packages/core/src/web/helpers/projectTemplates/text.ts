import { sprintf } from 'sprintf-js';

import { getWorkarea } from '@core/app/constants/workarea-constants';
import i18n from '@core/helpers/i18n';
import { getExampleLabel } from '@core/helpers/menubar/exampleLabels';
import type { ILang } from '@core/interfaces/ILang';

import type { AuthoredTemplate, CatalogEntry, TemplateOperation } from './types';

/** The localized name of an authored template; its document is named after it too */
export const getTemplateTitle = (item: AuthoredTemplate, lang: ILang = i18n.lang): string =>
  lang.project_templates.items?.[item.titleKey] ?? item.titleKey;

/** The card and document name: the template's title, or the File menu's name for the example */
export const getEntryTitle = (entry: CatalogEntry, lang: ILang = i18n.lang): string =>
  entry.kind === 'machine-example'
    ? getExampleLabel(entry.exampleKey, lang.topbar.menu)
    : getTemplateTitle(entry.item, lang);

const formatMm = (value: number) => String(Math.round(value * 10) / 10);

export const formatSize = (item: AuthoredTemplate, lang: ILang = i18n.lang): string =>
  sprintf(lang.project_templates.size, { height: formatMm(item.heightMm), width: formatMm(item.widthMm) });

export const formatStock = (item: AuthoredTemplate, lang: ILang = i18n.lang): string =>
  sprintf(lang.project_templates.stocks[item.stock], formatMm(item.thicknessMm));

export const formatOperations = (operations: TemplateOperation[], separator: string, lang: ILang = i18n.lang): string =>
  operations.map((operation) => lang.project_templates.operations[operation]).join(separator);

/**
 * One line under the card title. A machine example says only what it is and for which model:
 * it makes no claim about stock or a tested result.
 */
export const getEntrySummary = (entry: CatalogEntry, lang: ILang = i18n.lang): string => {
  const t = lang.project_templates;

  if (entry.kind === 'machine-example') {
    return [t.kind_machine_example, getWorkarea(entry.workarea).label].join(' · ');
  }

  return [
    formatSize(entry.item, lang),
    formatStock(entry.item, lang),
    formatOperations(entry.item.operations, t.operation_joiner, lang),
  ].join(' · ');
};

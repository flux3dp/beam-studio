import { sprintf } from 'sprintf-js';

import { getWorkarea } from '@core/app/constants/workarea-constants';
import enLang from '@core/app/lang/en';
import i18n from '@core/helpers/i18n';
import { getExampleLabel } from '@core/helpers/menubar/exampleLabels';
import type { ILang } from '@core/interfaces/ILang';

import type { AuthoredTemplate, CatalogEntry, TemplateOperation, TemplateStock } from './types';

/** The localized name of an authored template (English until translated); its document is named after it too */
export const getTemplateTitle = (item: AuthoredTemplate, lang: ILang = i18n.lang): string =>
  lang.project_templates.items?.[item.titleKey] ?? enLang.project_templates.items?.[item.titleKey] ?? item.titleKey;

/** The line under a template's title: what you get (empty when the template has none) */
export const getTemplatePitch = (item: AuthoredTemplate, lang: ILang = i18n.lang): string =>
  item.pitchKey
    ? (lang.project_templates.pitches?.[item.pitchKey] ?? enLang.project_templates.pitches?.[item.pitchKey] ?? '')
    : '';

/** Sheets of stock a variant is laid out on, as on its card: "3 sheets", or "1 sheet" */
export const formatSheets = (sheets: number = 1, lang: ILang = i18n.lang): string =>
  sheets > 1 ? sprintf(lang.project_templates.sheets, sheets) : lang.project_templates.one_sheet;

/** The card and document name: the template's title, or the File menu's name for the example */
export const getEntryTitle = (entry: CatalogEntry, lang: ILang = i18n.lang): string =>
  entry.kind === 'machine-example'
    ? getExampleLabel(entry.exampleKey, lang.topbar.menu)
    : getTemplateTitle(entry.item, lang);

const formatMm = (value: number) => String(Math.round(value * 10) / 10);

export const formatSize = (item: AuthoredTemplate, lang: ILang = i18n.lang): string =>
  sprintf(lang.project_templates.size, { height: formatMm(item.heightMm), width: formatMm(item.widthMm) });

const stockName = (stock: TemplateStock, lang: ILang) => lang.project_templates.stock_names[stock];

/** The main stock with its thickness, then any further stock by name: "3 mm plywood, acrylic" */
export const formatStock = (item: AuthoredTemplate, lang: ILang = i18n.lang): string =>
  [
    sprintf(lang.project_templates.stocks[item.stock], formatMm(item.thicknessMm)),
    ...(item.otherStocks ?? []).filter((stock) => stock !== item.stock).map((stock) => stockName(stock, lang)),
  ].join(lang.project_templates.list_joiner);

/**
 * The operations in order. With the card's joiner (`operation_joiner`), three or more read as a
 * list (`operation_list_joiner` before the last): 「雕刻、劃線與切割」; any other separator joins them alike.
 */
export const formatOperations = (
  operations: TemplateOperation[],
  separator: string,
  lang: ILang = i18n.lang,
): string => {
  const names = operations.map((operation) => lang.project_templates.operations[operation]);

  if (separator !== lang.project_templates.operation_joiner || names.length < 3) return names.join(separator);

  return names.slice(0, -1).join(lang.project_templates.operation_list_joiner) + separator + names[names.length - 1];
};

/**
 * One line under the card title. A machine example says only what it is and for which model:
 * it makes no claim about stock or a tested result.
 */
export const getEntrySummary = (entry: CatalogEntry, lang: ILang = i18n.lang): string => {
  const t = lang.project_templates;

  if (entry.kind === 'machine-example') {
    return [t.kind_machine_example, getWorkarea(entry.workarea).label].join(' · ');
  }

  // a project of several pieces says how many sheets it takes; its size is only its largest piece
  return [
    entry.item.sizeOf === 'largest-part' ? formatSheets(entry.variant.sheets, lang) : formatSize(entry.item, lang),
    formatStock(entry.item, lang),
    formatOperations(entry.item.operations, t.operation_joiner, lang),
  ].join(' · ');
};

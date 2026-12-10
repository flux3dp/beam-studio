import { getCategoryConfigs } from '@core/app/components/settings/modal/constants';
import { SettingCategory } from '@core/app/components/settings/modal/types';
import langEn from '@core/app/lang/en';
import type { ILang } from '@core/interfaces/ILang';

import type { FindResult } from '../types';

interface SettingAnchor {
  aliases?: string[];
  category: SettingCategory;
  /** id of the control; its row is `${focusId}-label` (SettingSwitch, SettingSelect) */
  focusId: string;
  label: (lang: ILang) => string;
}

/**
 * The first, reviewed Preferences controls (PRD §7): label, category and the ids the settings
 * categories render (categories/General, Camera, Privacy, AutoSave). Opening one scrolls to it and
 * focuses it; nothing is toggled, applied or reset.
 */
export const SETTING_ANCHORS: SettingAnchor[] = [
  { category: SettingCategory.GENERAL, focusId: 'select-lang', label: (lang) => lang.settings.language },
  {
    aliases: ['preview speed', '預覽速度'],
    category: SettingCategory.CAMERA,
    focusId: 'set-camera-preview-speed-level',
    label: (lang) => lang.settings.preview_movement_speed,
  },
  {
    category: SettingCategory.CAMERA,
    focusId: 'set-keep-preview-result',
    label: (lang) => lang.settings.keep_preview_result,
  },
  { category: SettingCategory.PRIVACY, focusId: 'set-sentry', label: (lang) => lang.settings.share_with_flux },
  // desktop only: getCategoryConfigs hides the whole category on web
  { category: SettingCategory.AUTOSAVE, focusId: 'set-auto-save', label: (lang) => lang.settings.autosave_enabled },
];

const SETTING_ORDER_BASE = 100_000;

/** Setting rows for the categories Preferences shows here, with the same visibility rules. */
export const getSettingResults = ({ isMobile, lang }: { isMobile: boolean; lang: ILang }): FindResult[] => {
  const categories = getCategoryConfigs(lang, { isMobile }).filter(({ visible }) => visible !== false);
  const enCategories = getCategoryConfigs(langEn, { isMobile });

  return SETTING_ANCHORS.flatMap(({ aliases = [], category, focusId, label }, index) => {
    const config = categories.find(({ key }) => key === category);

    if (!config) return [];

    const enCategory = enCategories.find(({ key }) => key === category)?.label ?? '';

    return [
      {
        activation: { category, focusId, rowId: `${focusId}-label`, type: 'setting' as const },
        aliases,
        disabled: false,
        enLabel: label(langEn),
        enPath: [langEn.topbar.menu.preferences, enCategory],
        id: `setting:${focusId}`,
        kind: 'setting' as const,
        label: label(lang),
        order: SETTING_ORDER_BASE + index,
        path: [lang.topbar.menu.preferences, config.label],
      },
    ];
  });
};

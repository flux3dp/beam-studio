import langEn from '@core/app/lang/en';
import type { ILang } from '@core/interfaces/ILang';

import { MENU_ALIASES } from '../constants';

import { getTokens } from './search';

const MACHINE_MENU_KEYS = [
  'calibrate_beambox_camera',
  'calibration',
  'check_firmware_updates',
  'dashboard',
  'download_log',
  'machine_info',
  'machines',
  'manual_configuration',
  'update_mainboard',
] as const;

const getMachineTerms = (lang: ILang): string[] =>
  [
    ...Object.values(MENU_ALIASES).flat(),
    ...[lang, langEn].flatMap(({ topbar: { menu } }) => [
      ...MACHINE_MENU_KEYS.map((key) => menu[key]),
      ...Object.values(menu.log),
    ]),
  ].flatMap(getTokens);

const CJK = /[぀-ヿ㐀-鿿豈-﫿]/;

/**
 * Whether a query asks for a machine command (calibration, firmware, logs, ...), to explain that
 * machine commands only appear once a machine is found. Latin words need two letters, so that a
 * single typed letter does not bring the hint up.
 */
export const isMachineQuery = (query: string, lang: ILang): boolean => {
  const terms = getMachineTerms(lang);

  return getTokens(query).some((token) =>
    CJK.test(token)
      ? terms.some((term) => term.includes(token))
      : token.length >= 2 && terms.some((term) => term.startsWith(token)),
  );
};

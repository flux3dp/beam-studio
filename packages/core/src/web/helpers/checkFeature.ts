import type { MaterialRegion } from '@core/interfaces/IMaterial';

import isDev from './is-dev';
import isWeb from './is-web';
import localeHelper from './locale-helper';

const enableAllMachines = window?.localStorage?.getItem('enableAllMachines') === 'true';

export const checkFpm1 = (): boolean => !isWeb();
/** BeamGo connects over USB through Swiftray, which the web version does not have. */
export const checkFbg1 = (): boolean => !isWeb();

/** Promark UV opens in every region on this day, local time; Taiwan and Palestine have it before. */
const FPM1_UV_RELEASE = new Date(2027, 0, 1);

export const checkFpm1UV = (): boolean =>
  !isWeb() &&
  (enableAllMachines || isDev() || localeHelper.isTw || localeHelper.isPs || Date.now() >= FPM1_UV_RELEASE.getTime());
export const checkBM24C = (): boolean => isDev() || localeHelper.isTwOrHk;
// TODO: Can be removed after we move all testing machine to fuv1
export const checkBM2UV = (): boolean => isDev();
export const checkBM2CurveEngraving = (): boolean => isDev();
export const checkFUV1 = (): boolean => enableAllMachines || isDev();

/**
 * Regions the Material Browser is rolled out to. Add a region here once its catalog
 * content (photography + shop links) is ready; the Preferences region picker appears
 * automatically once more than one is listed.
 */
export const materialBrowserRegions: Array<Exclude<MaterialRegion, 'global'>> = ['tw'];

const localeInRegion: Record<Exclude<MaterialRegion, 'global'>, () => boolean> = {
  eu: () => localeHelper.isEu,
  jp: () => localeHelper.isJp,
  tw: () => localeHelper.isTwOrHk,
  us: () => localeHelper.isNorthAmerica,
};

/** Flip once the 2.7.2 preset package is confirmed; until then only dev and the local flag see the browser */
const materialBrowserReleased = false;

export const checkMaterialBrowser = (): boolean =>
  isDev() ||
  window?.localStorage?.getItem('dev-material-browser') === 'true' ||
  (materialBrowserReleased && materialBrowserRegions.some((region) => localeInRegion[region]()));

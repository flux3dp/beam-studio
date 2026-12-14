import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import type { ILang } from '@core/interfaces/ILang';

// The original beamo has a documented Rotary & Feeder menu. Other models can feed without this menu.
export const getFeederPanelHint = (model: WorkAreaModel, lang: ILang): string =>
  model === 'fbm1' ? lang.support.connection.feeder_mode : '';

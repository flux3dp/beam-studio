import { sprintf } from 'sprintf-js';

import type { ServiceFailure } from '@core/app/constants/ipcEvents';
import type { ILang } from '@core/interfaces/ILang';

type Service = 'FLUXGhost' | 'Swiftray';

export const formatServiceNotice = (
  lang: ILang['support']['services'],
  name: Service,
  phase: 'interrupted' | 'restored' | 'starting' | 'startup',
  reason?: ServiceFailure,
): string => {
  const headline = sprintf(lang[phase], name);

  return reason ? `${headline} ${lang[reason]}` : headline;
};

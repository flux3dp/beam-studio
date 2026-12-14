import { sprintf } from 'sprintf-js';

import type { ServiceFailure } from '@core/app/constants/ipcEvents';
import i18n from '@core/helpers/i18n';

type Service = 'FLUXGhost' | 'Swiftray';

export const serviceNotice = (
  name: Service,
  phase: 'interrupted' | 'restored' | 'starting' | 'startup',
  reason?: ServiceFailure,
): string => {
  const lang = i18n.lang.support.services;
  const headline = sprintf(lang[phase], name);

  return reason ? `${headline} ${lang[reason]}` : headline;
};

export const promarkReconnectNotice = (): string =>
  [i18n.lang.support.services.unconfirmed, serviceNotice('Swiftray', 'restored')].join(' ');

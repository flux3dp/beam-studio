import type { ServiceFailure } from '@core/app/constants/ipcEvents';
import i18n from '@core/helpers/i18n';

import { formatServiceNotice } from './error/formatServiceNotice';

export const serviceNotice = (
  name: 'FLUXGhost' | 'Swiftray',
  phase: 'interrupted' | 'restored' | 'starting' | 'startup',
  reason?: ServiceFailure,
): string => formatServiceNotice(i18n.lang.support.services, name, phase, reason);

export const promarkReconnectNotice = (): string =>
  [i18n.lang.support.services.unconfirmed, serviceNotice('Swiftray', 'restored')].join(' ');

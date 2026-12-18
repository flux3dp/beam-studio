import { sprintf } from 'sprintf-js';

import type { ServiceFailure } from '@core/app/constants/ipcEvents';
import i18n from '@core/helpers/i18n';

import { formatServiceNotice } from './error/formatServiceNotice';

export const serviceNotice = (
  name: 'FLUXGhost' | 'Swiftray',
  phase: 'interrupted' | 'restored' | 'starting' | 'startup',
  reason?: ServiceFailure,
): string => formatServiceNotice(i18n.lang.support.services, name, phase, reason);

export const galvoReconnectNotice = (model: string): string => {
  const machine = model === 'fbg1' ? 'BeamGo' : 'Promark';

  return [sprintf(i18n.lang.support.services.unconfirmed, machine), serviceNotice('Swiftray', 'restored')].join(' ');
};

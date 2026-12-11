import { match, P } from 'ts-pattern';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';

export interface BeamyBot {
  /** Dify web-app code (the public share code of the chatbot) */
  code: string;
  /** Machine family the bot answers for; null for the universal bot */
  label: null | string;
}

/** The Dify app that answers for the work area's machine family */
export const getBeamyBot = (workarea: WorkAreaModel): BeamyBot =>
  match<WorkAreaModel, BeamyBot>(workarea)
    .with('fbm1', () => ({ code: 'bPvkL6zLs0RnJUm9', label: getWorkarea('fbm1').label })) // beamo
    .with(P.union('fbb1b', 'fbb1p'), () => ({
      code: 'N05117vn4lNB5WJk',
      label: `${getWorkarea('fbb1b').label} / ${getWorkarea('fbb1p').label}`,
    })) // Beambox, Beambox Pro
    .with('fbb2', () => ({ code: 'MmX2ialzth55uAjH', label: getWorkarea('fbb2').label })) // Beambox II
    .with('fhexa1', () => ({ code: '18ssC0u14uPrRxHJ', label: getWorkarea('fhexa1').label })) // HEXA
    .with('fpm1', () => ({ code: 'FtMMdyuoqCoKlnw1', label: getWorkarea('fpm1').label })) // Promark
    .with('ado1', () => ({ code: 'bG66TKuYtJ52GLGP', label: getWorkarea('ado1').label })) // Ador
    .with('fhx2rf', () => ({ code: '2yqEuvNfpGCz0RcH', label: getWorkarea('fhx2rf').label })) // HEXA RF
    .with('fbm2', () => ({ code: 'zvqEXpnWDXEBR4wr', label: getWorkarea('fbm2').label })) // Beamo II
    .otherwise(() => ({ code: 'bNnVJgi3N9b7X4KV', label: null })); // Universal

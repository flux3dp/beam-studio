import { match, P } from 'ts-pattern';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';

/**
 * Share code of the unified Beamy app on Dify Cloud ("Beamy (Unified)"). One chatflow answers for every
 * machine: it routes each question to that machine's knowledge base, using the `machine` input below
 * when the question names no machine (docs/prd/beamy-native-chat.md, §7.6).
 */
export const BEAMY_APP_CODE = 'XDkfJnr3zAfHJFAq';

export interface BeamyMachine {
  /** Machine family shown above the chat; null when Beamy answers in general */
  label: null | string;
  /** Value of the chatflow's `machine` input; one of the names its router knows */
  machine: string;
}

export const GENERAL_MACHINE = 'General';

/** The machine family Beamy answers for, from the document's work area */
export const getBeamyMachine = (workarea: WorkAreaModel): BeamyMachine =>
  match<WorkAreaModel, BeamyMachine>(workarea)
    .with('fbm1', () => ({ label: getWorkarea('fbm1').label, machine: 'beamo' }))
    .with(P.union('fbb1b', 'fbb1p'), () => ({
      label: `${getWorkarea('fbb1b').label} / ${getWorkarea('fbb1p').label}`,
      machine: 'Beambox',
    }))
    .with('fbb2', () => ({ label: getWorkarea('fbb2').label, machine: 'Beambox II' }))
    .with('fhexa1', () => ({ label: getWorkarea('fhexa1').label, machine: 'HEXA' }))
    .with('fpm1', () => ({ label: getWorkarea('fpm1').label, machine: 'Promark' }))
    .with('ado1', () => ({ label: getWorkarea('ado1').label, machine: 'Ador' }))
    .with('fhx2rf', () => ({ label: getWorkarea('fhx2rf').label, machine: 'HEXA RF' }))
    .with('fbm2', () => ({ label: getWorkarea('fbm2').label, machine: 'beamo II' }))
    .otherwise(() => ({ label: null, machine: GENERAL_MACHINE }));

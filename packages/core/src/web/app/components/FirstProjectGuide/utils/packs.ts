import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getActiveLang } from '@core/helpers/i18n';

import { STARTER_PACKS } from '../manifest';
import type { StarterPack, StarterPackCopy } from '../types';

/** The approved pack for exactly this model; null (reading edition) when there is none */
export const getApprovedPack = (model: undefined | WorkAreaModel): null | StarterPack =>
  (model && STARTER_PACKS.find((pack) => pack.model === model && !!pack.approvedReview)) || null;

/** Every model that has an approved pack */
export const getPilotModels = (): WorkAreaModel[] =>
  STARTER_PACKS.filter((pack) => !!pack.approvedReview).map(({ model }) => model);

/** The pack's words in the active language, English when the pack does not have it */
export const getPackCopy = (pack: StarterPack): StarterPackCopy => pack.copy[getActiveLang()] ?? pack.copy.en;

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import i18n, { getActiveLang } from '@core/helpers/i18n';

import { STARTER_PACKS } from '../manifest';
import type { StarterPack, StarterPackCopy } from '../types';

/** The approved pack for exactly this model; null (reading edition) when there is none */
export const getApprovedPack = (model: undefined | WorkAreaModel): null | StarterPack =>
  (model && STARTER_PACKS.find((pack) => pack.model === model && !!pack.approvedReview)) || null;

/** Every model that has an approved pack */
export const getPilotModels = (): WorkAreaModel[] =>
  STARTER_PACKS.filter((pack) => !!pack.approvedReview).map(({ model }) => model);

/**
 * The names the pack's layers get on the canvas: an engraving layer is called what the editor calls
 * one in the user's language (`layer_panel.layer_engraving`, as an opened example's is), any other
 * name stays as the pack has it. The pack's files keep their own names; only the canvas is localized.
 */
export const getStarterLayerNames = (pack: StarterPack): string[] =>
  pack.layers.map((name) =>
    /^engraving$/i.test(name) ? i18n.lang.beambox.right_panel.layer_panel.layer_engraving : name,
  );

/** The pack's words in the active language, English when the pack does not have it */
export const getPackCopy = (pack: StarterPack): StarterPackCopy => pack.copy[getActiveLang()] ?? pack.copy.en;

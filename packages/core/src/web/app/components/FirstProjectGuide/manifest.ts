import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';

import type { StarterPack } from './types';

/**
 * beamo II in space, revision 1 (docs/prd/first-engraving-onboarding.md §8): the space picture of
 * the beamo II example (`apps/app/public/examples/beamo_2_example_laser.bvg`) with its engraving
 * layer only. The derivative keeps the source bytes and drops the cutting outline's layer; its
 * picture is also bundled on its own, same bytes, for both editions to show.
 *
 * The physical edition is released by setting `approvedReview` to the reference of the Product +
 * Hardware Safety review that covered this exact revision (both digests, recipe, stock, head, focus
 * sequence, localized safety copy and the finished specimen's photo; PRD §9 PR 7). Until then it is
 * null and every machine reads. A changed byte, setting, stock or sentence is a new revision that
 * needs its own approval; nulling this again is the rollback.
 *
 * Enabled 2026-12-11 by the product owner so the physical edition can be tested on beamo II. This
 * is not the Product + Hardware Safety review (PRD open decision 3 is still open): replace the
 * reference with that review's once it is done, or set it back to null before a release without it.
 */
export const BM2_SPACE_BADGE: StarterPack = {
  approvedReview: 'owner-test-2026-12-11 (hardware safety review pending)',
  artwork: {
    kind: 'bm2-example-raster',
    picture: {
      height: 492,
      path: 'assets/first-project-guide/bm2-space-badge-v1.png',
      sha256: 'b05961871eda89633e6970e881a26f8acd868ed818efcdbe870f524d84bc9909',
      width: 492,
    },
    sizeUnits: 492.25606,
    source: {
      path: 'apps/app/public/examples/beamo_2_example_laser.bvg',
      sha256: 'abfe6acb5694edd963fc2f6fa2e092e311429f2183ca1428a0d83d661e4a7674',
    },
  },
  asset: {
    path: 'assets/first-project-guide/bm2-space-badge-v1.bvg',
    sha256: 'e44d7b71afa0192a13f39456cefc206a18314e352669950d2d79ea11fa5ad256',
  },
  // the stock is the plank from the beamo II accessory box (FLUX 101 lesson 2-1, Unboxing Guide) and the
  // safety sentence the app already ships; the pack keeps only its own words (product owner, 2026-12-11)
  copy: {
    en: {
      focusSteps: [
        'With the machine idle, lay the blank flat on the bed.',
        // the shipped direction, calibration.beamo2_autofocus_material
        'Manually move the laser head above the material, then lower the focus probe to trigger autofocus.',
        'Keep your hands clear as the machine focuses. When it has stopped, check that the probe is stowed, then close the lid.',
      ],
      inspect:
        'Wait for the fumes to clear, then open the lid. Is the whole picture on the wood, with readable lettering?',
      name: 'beamo II in space',
    },
    'zh-tw': {
      focusSteps: [
        '確認機器已停止動作，再將木板平放在工作平台上。',
        '請手動將雷射頭移至材料上方，然後放下對焦探針以觸發自動對焦。',
        '對焦時請讓雙手遠離移動部件。等機器停止動作，確認探針已收起，再關上門蓋。',
      ],
      inspect: '等煙霧散去再打開門蓋。整個圖案都在木板上、文字清楚嗎？',
      name: 'beamo II 太空之旅',
    },
  },
  id: 'bm2-space-badge',
  layers: ['engraving'],
  model: 'fbm2',
  // the example's own engraving layer, unchanged
  recipe: {
    airAssist: 100,
    dpi: 'medium',
    module: LayerModule.LASER_UNIVERSAL,
    passes: 1,
    power: 10,
    shading: true,
    speed: 300,
  },
  resultPhoto: null,
  revision: 1,
};

/**
 * The reviewed starter packs, one per exact machine model. Only a pack with an `approvedReview`
 * can be made (`utils/packs.ts`); removing or nulling that approval is the rollback, and restores the
 * reading edition and the checklist's View steps without touching recorded progress or projects.
 */
export const STARTER_PACKS: ReadonlyArray<StarterPack> = [BM2_SPACE_BADGE];

/**
 * The project the reading edition illustrates, approved or not: its picture, size and name only;
 * only an approved physical edition opens it on the canvas.
 */
export const READING_EXAMPLE_PACK: StarterPack = BM2_SPACE_BADGE;

/**
 * The machine the reading edition is written for when it is opened without one, or for a machine
 * of a model the app does not know: beamo II, whose example image the guide shows
 */
export const READING_EXAMPLE_MODEL: WorkAreaModel = READING_EXAMPLE_PACK.model;

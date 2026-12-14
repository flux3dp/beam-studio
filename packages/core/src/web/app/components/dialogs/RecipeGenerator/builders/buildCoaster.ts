import { COASTER, SCENE_PER_MM } from '../constants';
import type { CoasterValues, GeometryResult, Mark, TextInk } from '../types';

import type { Box } from './geometry';
import {
  circle,
  compound,
  engraving,
  fitInto,
  fitText,
  isSoundGeometry,
  roundedRect,
  TEXT_TOO_SMALL,
  withPaperProject,
} from './geometry';
import { MOTIF_PATHS } from './motifs';

/**
 * Coaster: one cut outline (circle, or rounded square with 4 mm corners) and, engraved inside a central
 * square of 60% of the size, the motif and/or one line of lettering. With both, the motif fills the top
 * 60% of that square and the lettering the bottom 30%; with one, it is centred in the square.
 *
 * @param textPathData the lettering outlined in any unit (y down), or null without text
 */
export const buildCoasterGeometry = (values: CoasterValues, textPathData: null | TextInk): GeometryResult =>
  withPaperProject((): GeometryResult => {
    const size = values.sizeMm * SCENE_PER_MM;
    const outline =
      values.shape === 'circle'
        ? circle(size / 2, size / 2, size / 2)
        : roundedRect({ height: size, width: size, x: 0, y: 0 }, COASTER.cornerRadiusMm * SCENE_PER_MM);
    const side = size * COASTER.contentShare;
    const square: Box = { height: side, width: side, x: (size - side) / 2, y: (size - side) / 2 };
    const hasMotif = values.motif !== 'none';
    const hasText = textPathData !== null;
    const motifBox = hasText ? { ...square, height: side * COASTER.motifShare } : square;
    const textBox = hasMotif
      ? { ...square, height: side * COASTER.textShare, y: square.y + side * (1 - COASTER.textShare) }
      : square;
    const engrave: Mark[] = [];

    if (values.motif !== 'none') {
      const motif = compound(MOTIF_PATHS[values.motif]);

      fitInto(motif, motifBox);
      engrave.push(motif.pathData);
    }

    if (hasText) {
      const lettering = fitText(textPathData, textBox, COASTER.textMaxHeightMm * SCENE_PER_MM);

      if (lettering === null) return { issues: TEXT_TOO_SMALL, ok: false };

      engrave.push(lettering);
    }

    const marks = engraving(engrave);

    if (!isSoundGeometry([outline], marks.engrave)) throw new Error('Coaster geometry is not valid');

    return {
      build: { cut: [outline.pathData], ...marks, heightMm: values.sizeMm, widthMm: values.sizeMm },
      ok: true,
    };
  });

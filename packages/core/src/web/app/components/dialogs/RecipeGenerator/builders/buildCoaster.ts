import { COASTER, SCENE_PER_MM } from '../constants';
import type { Artwork, CoasterValues, GeometryResult, Mark, TextInk } from '../types';

import type { Box } from './geometry';
import { compound, engraving, fitInto, fitText, isSoundGeometry, TEXT_TOO_SMALL, withPaperProject } from './geometry';
import { MOTIF_PATHS } from './motifs';
import { coasterOutline, makeFrame, trimLayout } from './ornaments';

/**
 * Coaster: one cut outline and, engraved inside a central
 * square of 60% of the size, the motif and/or one line of lettering. With both, the motif fills the top
 * 60% of that square and the lettering the bottom 30%; with one, it is centred in the square.
 *
 * @param textPathData the lettering outlined in any unit (y down), or null without text
 */
export const buildCoasterGeometry = (
  values: CoasterValues,
  textPathData: null | TextInk,
  artwork: Artwork = {},
): GeometryResult =>
  withPaperProject((): GeometryResult => {
    const size = values.sizeMm * SCENE_PER_MM;
    const edge = (inset: number) => coasterOutline(values.shape, size, inset);
    const outline = edge(0);
    const layout = trimLayout(values, size, size, values.shape);
    const framed = layout.extent > 0;
    const margin = Math.max(41, layout.extent + 10);
    const side = framed
      ? Math.min(size * COASTER.contentShare, (size * 0.91 - 2 * margin) / Math.SQRT2)
      : size * COASTER.contentShare;
    const available = values.shape === 'shield' ? Math.min(side, (size - (framed ? 2 * margin + 8 : 20)) * 0.53) : side;
    const scenic = layout.accent === 'fleur' || layout.accent === 'alpine';
    const content = scenic
      ? Math.min(available, (size - layout.start * 2) * (values.shape === 'shield' ? 0.46 : 0.54))
      : available;
    const square: Box = { height: content, width: content, x: (size - content) / 2, y: (size - content) / 2 };
    const hasMotif = Boolean(values.leftIcon) || values.motif !== 'none';
    const hasText = textPathData !== null;
    const motifBox = hasText ? { ...square, height: content * COASTER.motifShare } : square;
    const labelWidth = Math.min(size * 0.7, size - 2 * margin - 24);
    const textBox = hasMotif
      ? { ...square, height: content * COASTER.textShare, y: square.y + content * (1 - COASTER.textShare) }
      : layout.accent === 'alpine' && values.shape === 'hexagon'
        ? { ...square, width: labelWidth, x: (size - labelWidth) / 2 }
        : square;
    const engrave: Mark[] = [];

    const ink = values.leftIcon ? artwork[values.leftIcon] : values.motif === 'none' ? null : MOTIF_PATHS[values.motif];

    if (hasMotif) {
      if (!ink) throw new Error('Missing coaster artwork');

      const motif = compound(ink);

      if (!fitInto(motif, motifBox)) throw new Error('Invalid coaster artwork');

      engrave.push(motif.pathData);
    }

    if (hasText) {
      const lettering = fitText(textPathData, textBox, COASTER.textMaxHeightMm * SCENE_PER_MM);

      if (lettering === null) return { issues: TEXT_TOO_SMALL, ok: false };

      engrave.push(lettering);
    }

    const rim = makeFrame(layout, edge, size, size, values.shape);

    engrave.push(...rim);

    const marks = engraving(engrave);

    if (!isSoundGeometry([outline], marks.engrave)) throw new Error('Coaster geometry is not valid');

    return {
      build: {
        cut: [outline.pathData],
        ...marks,
        ...(rim.length && { rimCount: rim.length }),
        heightMm: values.sizeMm,
        widthMm: values.sizeMm,
      },
      ok: true,
    };
  });

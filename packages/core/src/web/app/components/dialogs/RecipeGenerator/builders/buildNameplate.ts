import { NAMEPLATE, SCENE_PER_MM } from '../constants';
import type { GeometryResult, NameplateValues, TextInk } from '../types';

import { circle, engraving, fitText, isSoundGeometry, roundedRect, TEXT_TOO_SMALL, withPaperProject } from './geometry';

/**
 * Nameplate: a rounded rectangle (3 mm corners) to cut, optionally two 4 mm mounting holes on the
 * horizontal centreline 6 mm from the left and right edges, and one engraved line of lettering centred
 * in the plate inset 4 mm (12 mm left and right with holes), at most 60% of the plate height tall.
 *
 * @param textPathData the name outlined in any unit (y down)
 */
export const buildNameplateGeometry = (values: NameplateValues, textPathData: TextInk): GeometryResult =>
  withPaperProject((): GeometryResult => {
    const width = values.widthMm * SCENE_PER_MM;
    const height = values.heightMm * SCENE_PER_MM;
    const outline = roundedRect({ height, width, x: 0, y: 0 }, NAMEPLATE.cornerRadiusMm * SCENE_PER_MM);
    const holeRadius = (NAMEPLATE.holeDiameterMm / 2) * SCENE_PER_MM;
    const holeInset = NAMEPLATE.holeEdgeDistanceMm * SCENE_PER_MM;
    const holes =
      values.holes === 'pair'
        ? [circle(holeInset, height / 2, holeRadius), circle(width - holeInset, height / 2, holeRadius)]
        : [];
    const inset = NAMEPLATE.textInsetMm * SCENE_PER_MM;
    const sideInset = (values.holes === 'pair' ? NAMEPLATE.textInsetWithHolesMm : NAMEPLATE.textInsetMm) * SCENE_PER_MM;
    const lettering = fitText(
      textPathData,
      { height: height - 2 * inset, width: width - 2 * sideInset, x: sideInset, y: inset },
      height * NAMEPLATE.textMaxHeightShare,
    );

    if (lettering === null) return { issues: TEXT_TOO_SMALL, ok: false };

    // internal contours are cut before the outer boundary releases the part
    const cut = [...holes, outline];

    const marks = engraving([lettering]);

    if (!isSoundGeometry(cut, marks.engrave)) throw new Error('Nameplate geometry is not valid');

    return {
      build: {
        cut: cut.map((item) => item.pathData),
        ...marks,
        heightMm: values.heightMm,
        widthMm: values.widthMm,
      },
      ok: true,
    };
  });

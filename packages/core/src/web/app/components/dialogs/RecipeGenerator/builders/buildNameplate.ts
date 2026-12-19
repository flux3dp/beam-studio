import { MIN_TEXT_HEIGHT_MM, NAMEPLATE, SCENE_PER_MM } from '../constants';
import type { Artwork, GeometryResult, Mark, NameplateValues, TextInk } from '../types';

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
import { makeFrame, trimLayout } from './ornaments';

/**
 * Nameplate: a rounded rectangle (3 mm corners) to cut, optionally two 4 mm mounting holes on the
 * horizontal centreline 6 mm from the left and right edges, and one engraved line of lettering centred
 * in the plate inset 4 mm (12 mm left and right with holes), at most 60% of the plate height tall.
 *
 * @param textPathData the name outlined in any unit (y down)
 */
export const buildNameplateGeometry = (
  values: NameplateValues,
  textPathData: TextInk,
  artwork: Artwork = {},
): GeometryResult =>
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
    const { frame, leftIcon, mirror, rightIcon } = values;
    const trim = trimLayout(values, width, height, undefined, holes.length > 0);
    const framed = trim.accent || (frame && frame !== 'none');
    const padding = framed ? 15 : 0;
    const inner = width - 2 * (sideInset + padding);
    const margin = inset + padding;
    const spacing = trim.accent && trim.top && trim.bottom ? 36 : 28;
    const safe = Math.max(margin, Math.min(trim.extent + spacing, (height - 40) / 2));
    const upper = trim.top ? safe : margin;
    const lower = trim.bottom ? safe : margin;
    const lineHeight = height - upper - lower;
    const marksToFit: Mark[] = [];
    const count = Number(Boolean(leftIcon)) + Number(Boolean(rightIcon));
    const gap = Math.min(33, inner * 0.06);
    const maxSize = Math.min(lineHeight * 0.82, height * 0.36, inner * 0.2);
    const textBounds = compound(textPathData).bounds;
    // Reserve enough room for the smallest allowed lettering before choosing icon size.
    const minWidth = (textBounds.width * MIN_TEXT_HEIGHT_MM * SCENE_PER_MM) / textBounds.height;
    // Solve iconSize <= .82 * fitted letter height, allowing both icons to shrink
    // before a long name. Keep a 3 mm minimum to avoid disappearing details.
    const aspect = textBounds.width / textBounds.height;
    const proportional = (0.82 * (inner - count * gap)) / (aspect + 0.82 * count);
    const iconSize = count ? Math.max(30, Math.min(maxSize, proportional, (inner - minWidth) / count - gap)) : 0;
    const offset = iconSize + gap;
    const box = {
      height: lineHeight,
      width: inner - count * offset,
      x: sideInset + padding + (leftIcon ? offset : 0),
      y: upper,
    };
    const lettering = fitText(
      textPathData,
      box,
      height * (trim.accent ? 0.38 : framed || count ? 0.49 : NAMEPLATE.textMaxHeightShare),
    );

    if (lettering === null) return { issues: TEXT_TOO_SMALL, ok: false };

    marksToFit.push(lettering);

    const placeIcon = (key: string, x: number, reflect: boolean) => {
      if (!artwork[key]) throw new Error('Missing nameplate artwork');

      const icon = compound(artwork[key]);

      if (reflect) icon.scale(-1, 1);

      if (!fitInto(icon, { height: iconSize, width: iconSize, x, y: upper + (lineHeight - iconSize) / 2 })) {
        throw new Error('Invalid nameplate artwork');
      }

      marksToFit.push(icon.pathData);
    };

    if (leftIcon) placeIcon(leftIcon, sideInset + padding, false);

    if (rightIcon) placeIcon(rightIcon, width - sideInset - padding - iconSize, Boolean(mirror));

    const edge = (margin: number) =>
      roundedRect(
        { height: height - 2 * margin, width: width - 2 * margin, x: margin, y: margin },
        Math.max(5, NAMEPLATE.cornerRadiusMm * SCENE_PER_MM - margin),
      );

    marksToFit.push(
      ...makeFrame(
        trim,
        edge,
        width,
        height,
        undefined,
        compound(typeof lettering === 'string' ? lettering : lettering.d).bounds.width,
      ),
    );

    // Internal contours are cut before the outer boundary releases the part.
    const cut = [...holes, outline];
    const marks = engraving(marksToFit);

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

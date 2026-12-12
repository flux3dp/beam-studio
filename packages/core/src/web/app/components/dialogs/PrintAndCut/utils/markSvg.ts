import { dpmm } from '@core/app/actions/beambox/constant';
import { TAG_CELLS, TAG_PATHS } from '@core/helpers/device/promark/calibration-tags';

import type { MarkType } from '../constants';
import { getMarkHalfSizePx, markBaseRadiusPx, markRadiusPx, TAG_SIZE_MM } from '../constants';

import type { MarkPosition } from './layout';

/**
 * SVG markup of the alignment marks, in canvas px: the base under each mark,
 * then the mark. Shared by the PDF and the dialog preview so the two cannot
 * drift apart.
 *
 * An ArUco mark's id is its index in `marks` (top-left, top-right, bottom-left,
 * bottom-right): the detection matches the tags to the marks by it. Only the
 * black cells are drawn; the white ones show the base, or the paper.
 * @param baseColor null draws the marks alone
 */
export const buildMarksSvg = (marks: MarkPosition[], markType: MarkType, baseColor: null | string): string =>
  marks
    .map(({ cx, cy }, index) => {
      if (markType === 'dot') {
        return (
          (baseColor ? `<circle cx="${cx}" cy="${cy}" r="${markBaseRadiusPx}" fill="${baseColor}"/>` : '') +
          `<circle cx="${cx}" cy="${cy}" r="${markRadiusPx}" fill="#000"/>`
        );
      }

      const half = getMarkHalfSizePx(markType);
      const tagSize = TAG_SIZE_MM * dpmm;
      const base = baseColor
        ? `<rect x="${cx - half}" y="${cy - half}" width="${2 * half}" height="${2 * half}" fill="${baseColor}"/>`
        : '';

      return (
        base +
        `<path d="${TAG_PATHS[index]}" fill="#000" ` +
        `transform="translate(${cx - tagSize / 2} ${cy - tagSize / 2}) scale(${tagSize / TAG_CELLS})"/>`
      );
    })
    .join('');

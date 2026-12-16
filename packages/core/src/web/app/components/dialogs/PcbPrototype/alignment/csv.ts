import type { Point } from '../types';

import type { Alignment } from './registration';
import { validateAlignment } from './registration';

export const csvLimit = 4096;

// Only three plain decimal rows in the fixture's Y-up millimetre frame.
// Deliberately reject alternate units, partial rows and duplicate identifiers.
export function withMeasurements(a: Alignment, text: string): Alignment | null {
  if (text.length > csvLimit) return null;

  const rows = text
    .trim()
    .split(/\r\n?|\n/)
    .map((line) => line.split(',').map((field) => field.trim()));

  if (/^id,(?:x_mm,y_mm|x,y)$/i.test(rows[0].join(','))) rows.shift();

  if (rows.length !== 3) return null;

  const measured: Point[] = [];
  const decimal = /^[+-]?(?:\d+(?:\.\d{1,12})?|\.\d{1,12})$/;

  for (const row of rows) {
    const [id, x, y] = row;

    if (row.length !== 3 || !/^F[123]$/i.test(id) || !decimal.test(x) || !decimal.test(y)) return null;

    const i = Number(id[1]) - 1;

    if (measured[i]) return null;

    measured[i] = { x: Number(x), y: Number(y) };
  }

  const result = { ...a, measured, nominal: false };

  return validateAlignment(result) ? result : null;
}

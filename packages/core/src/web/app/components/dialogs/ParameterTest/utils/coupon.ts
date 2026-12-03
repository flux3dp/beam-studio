import type { TestAxis } from '../constants';
import type { Cell } from '../types';

/** Geometry of a grid coupon, in mm from its top left corner. */
export const COUPON_LAYOUT = {
  cell: 6,
  gap: 1.5,
  /** left of the grid: the row numbers; above it: the column letters */
  labelBand: 4,
  /** the block engraved first and never judged: a job's first list may come out without light */
  warmup: 2,
} as const;

export interface CouponCell extends Cell {
  /** top left of the cell, mm from the coupon's top left */
  x: number;
  y: number;
}

export interface CouponPlan {
  cells: CouponCell[];
  colLabels: Array<{ text: string; x: number; y: number }>;
  heightMm: number;
  rowLabels: Array<{ text: string; x: number; y: number }>;
  /** the block engraved first, top left of the coupon */
  warmup: { size: number; x: number; y: number };
  widthMm: number;
}

const columnLetter = (i: number): string => String.fromCharCode(65 + i);

/** Lays a column axis x row axis grid out: one cell per pair, lettered by column and numbered by row. */
export const planGridCoupon = (col: TestAxis, row: TestAxis): CouponPlan => {
  const { cell, gap, labelBand, warmup } = COUPON_LAYOUT;
  const step = cell + gap;
  const cells: CouponCell[] = [];

  row.values.forEach((rowValue, r) => {
    col.values.forEach((colValue, c) => {
      cells.push({
        id: `${columnLetter(c)}${r + 1}`,
        values: { [col.key]: colValue, [row.key]: rowValue },
        x: labelBand + c * step,
        y: labelBand + r * step,
      });
    });
  });

  return {
    cells,
    colLabels: col.values.map((_, c) => ({ text: columnLetter(c), x: labelBand + c * step + cell / 2, y: labelBand / 2 })),
    heightMm: labelBand + row.values.length * step - gap,
    rowLabels: row.values.map((_, r) => ({ text: String(r + 1), x: labelBand / 2, y: labelBand + r * step + cell / 2 })),
    warmup: { size: warmup, x: 0, y: 0 },
    widthMm: labelBand + col.values.length * step - gap,
  };
};

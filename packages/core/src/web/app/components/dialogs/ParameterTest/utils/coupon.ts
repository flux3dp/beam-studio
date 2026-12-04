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
  /** height of a cell, mm */
  cellHeightMm: number;
  /** width of a cell, mm (its side, where it is square) */
  cellMm: number;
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
export const planGridCoupon = (
  col: TestAxis,
  row: TestAxis,
  skipped: string[] = [],
  gap: number = COUPON_LAYOUT.gap,
  cell: number = COUPON_LAYOUT.cell,
  cellHeight: number = cell,
): CouponPlan => {
  const { labelBand, warmup } = COUPON_LAYOUT;
  const step = cell + gap;
  const stepY = cellHeight + gap;
  const cells: CouponCell[] = [];

  row.values.forEach((rowValue, r) => {
    col.values.forEach((colValue, c) => {
      const id = `${columnLetter(c)}${r + 1}`;

      cells.push({
        id,
        ...(skipped.includes(id) ? { skipped: true } : {}),
        values: { [col.key]: colValue, [row.key]: rowValue },
        x: labelBand + c * step,
        y: labelBand + r * stepY,
      });
    });
  });

  return {
    cellHeightMm: cellHeight,
    cellMm: cell,
    cells,
    colLabels: col.values.map((_, c) => ({ text: columnLetter(c), x: labelBand + c * step + cell / 2, y: labelBand / 2 })),
    heightMm: labelBand + row.values.length * stepY - gap,
    rowLabels: row.values.map((_, r) => ({ text: String(r + 1), x: labelBand / 2, y: labelBand + r * stepY + cellHeight / 2 })),
    warmup: { size: warmup, x: 0, y: 0 },
    widthMm: labelBand + col.values.length * step - gap,
  };
};

/** As many values as an axis may have for the coupon to fit a 60 mm slot: 7 at the default gap, 6 at 4 mm. */
export const maxAxisValues = (gap: number = COUPON_LAYOUT.gap, cell: number = COUPON_LAYOUT.cell): number =>
  Math.max(1, Math.floor((60 - COUPON_LAYOUT.labelBand + gap) / (cell + gap)));

/** The row a cell is in, 1-based: the number its id ends with. */
export const rowOf = (cell: Cell): number => Number(/\d+$/.exec(cell.id)?.[0] ?? 0);

/** Parameters where the lower value is the stronger mark; everywhere else higher is stronger. */
const STRONGER_WHEN_LOWER = new Set(['speed']);

/**
 * An axis typed by hand ("20, 30 40、50"): numbers only, each once, no more than fit a slot, weakest first --
 * ascending, except for a parameter where the lower value marks harder (`key`). With both axes laid out so,
 * a grid's weakest cell is its top left one and its strongest its bottom right one.
 */
export const parseAxisValues = (text: string, max: number = maxAxisValues(), key = ''): number[] =>
  [...new Set(text.split(/[^\d.+-]+/).filter(Boolean).map(Number).filter(Number.isFinite))]
    .sort((a, b) => (STRONGER_WHEN_LOWER.has(key) ? b - a : a - b))
    .slice(0, max);

/**
 * The cells that are engraved, in the order they are: as the grid reads, the first row left to right, then the
 * second. The axes run weakest first (parseAxisValues), so a job starts at the weak corner and reaches the
 * strong one last.
 */
export const engraveOrder = <T extends Cell>(cells: T[]): T[] => cells.filter((c) => !c.skipped);

/**
 * Whether a job took noticeably longer or shorter than the export said it would: by more than a tenth, and by
 * no less than half a minute (a short job's start-up alone is a large share of it).
 */
export const timeMismatch = (estimatedS: number | undefined, actualS: number | undefined): boolean => {
  if (estimatedS === undefined || actualS === undefined) return false;

  return Math.abs(actualS - estimatedS) > Math.max(30, estimatedS * 0.1);
};

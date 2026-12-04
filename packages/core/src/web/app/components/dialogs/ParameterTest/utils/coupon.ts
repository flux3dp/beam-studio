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
  /** side of a cell, mm */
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
): CouponPlan => {
  const { labelBand, warmup } = COUPON_LAYOUT;
  const step = cell + gap;
  const cells: CouponCell[] = [];

  row.values.forEach((rowValue, r) => {
    col.values.forEach((colValue, c) => {
      const id = `${columnLetter(c)}${r + 1}`;

      cells.push({
        id,
        ...(skipped.includes(id) ? { skipped: true } : {}),
        values: { [col.key]: colValue, [row.key]: rowValue },
        x: labelBand + c * step,
        y: labelBand + r * step,
      });
    });
  });

  return {
    cellMm: cell,
    cells,
    colLabels: col.values.map((_, c) => ({ text: columnLetter(c), x: labelBand + c * step + cell / 2, y: labelBand / 2 })),
    heightMm: labelBand + row.values.length * step - gap,
    rowLabels: row.values.map((_, r) => ({ text: String(r + 1), x: labelBand / 2, y: labelBand + r * step + cell / 2 })),
    warmup: { size: warmup, x: 0, y: 0 },
    widthMm: labelBand + col.values.length * step - gap,
  };
};

/** As many values as an axis may have for the coupon to fit a 60 mm slot: 7 at the default gap, 6 at 4 mm. */
export const maxAxisValues = (gap: number = COUPON_LAYOUT.gap, cell: number = COUPON_LAYOUT.cell): number =>
  Math.max(1, Math.floor((60 - COUPON_LAYOUT.labelBand + gap) / (cell + gap)));

/** The row a cell is in, 1-based: the number its id ends with. */
export const rowOf = (cell: Cell): number => Number(/\d+$/.exec(cell.id)?.[0] ?? 0);

/** An axis typed by hand ("20, 30 40、50"): numbers only, each once, ascending, no more than fit a slot. */
export const parseAxisValues = (text: string, max: number = maxAxisValues()): number[] =>
  [...new Set(text.split(/[^\d.+-]+/).filter(Boolean).map(Number).filter(Number.isFinite))]
    .sort((a, b) => a - b)
    .slice(0, max);

/** Parameters where the lower value is the stronger mark; everywhere else higher is stronger. */
const STRONGER_WHEN_LOWER = new Set(['speed']);

/**
 * The cells that are engraved, weakest first: should a material turn out not to stand the strong end of a
 * grid, the job can be stopped before it gets there. Strength is the sum of a cell's ranks on its axes.
 */
export const engraveOrder = <T extends Cell>(cells: T[], keys: string[]): T[] => {
  const ranks = Object.fromEntries(
    keys.map((key) => {
      const values = [...new Set(cells.map((c) => c.values[key]))].sort((a, b) => a - b);

      if (STRONGER_WHEN_LOWER.has(key)) values.reverse();

      return [key, new Map(values.map((v, i) => [v, i]))];
    }),
  );
  const strength = (cell: T): number => keys.reduce((sum, key) => sum + (ranks[key].get(cell.values[key]) ?? 0), 0);

  return cells
    .filter((c) => !c.skipped)
    .map((cell, index) => ({ cell, index, strength: strength(cell) }))
    .sort((a, b) => a.strength - b.strength || a.index - b.index)
    .map(({ cell }) => cell);
};

/**
 * Whether a job took noticeably longer or shorter than the export said it would: by more than a tenth, and by
 * no less than half a minute (a short job's start-up alone is a large share of it).
 */
export const timeMismatch = (estimatedS: number | undefined, actualS: number | undefined): boolean => {
  if (estimatedS === undefined || actualS === undefined) return false;

  return Math.abs(actualS - estimatedS) > Math.max(30, estimatedS * 0.1);
};

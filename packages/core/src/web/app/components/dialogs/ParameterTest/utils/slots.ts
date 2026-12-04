import { BOARD_MARGIN_MM, SLOT_SIZE_MM } from '../constants';
import type { Board, Slot } from '../types';

/** How many slots fit a board, columns x rows, inside its margin. */
export const slotGrid = (widthMm: number, heightMm: number): { cols: number; rows: number } => ({
  cols: Math.max(0, Math.floor((widthMm - 2 * BOARD_MARGIN_MM) / SLOT_SIZE_MM)),
  rows: Math.max(0, Math.floor((heightMm - 2 * BOARD_MARGIN_MM) / SLOT_SIZE_MM)),
});

export const makeBoard = (
  index: number,
  widthMm: number,
  heightMm: number,
  origin: { x: number; y: number } = { x: 0, y: 0 },
): Board => {
  const { cols, rows } = slotGrid(widthMm, heightMm);
  const slots: Slot[] = Array.from({ length: cols * rows }, (_, i) => ({ n: i + 1, state: 'free' }));

  return { heightMm, index, origin, slots, widthMm };
};

/**
 * Where to put a board for a head: far enough right and down that the head reaches all of it (file
 * coordinates stay positive, with room for the gantry's approach) and the distance sensor can be brought
 * over its top edge.
 */
export const defaultBoardOrigin = (toolheadShift: { x: number; y: number }): { x: number; y: number } => ({
  x: Math.round((Math.max(0, toolheadShift.x) + 10) * 10) / 10,
  y: Math.round((Math.max(0, toolheadShift.y) + 5) * 10) / 10,
});

/** The next slot a coupon goes to: the lowest free one, or null when the board is full. */
export const nextFreeSlot = (board: Board): null | number => board.slots.find((s) => s.state === 'free')?.n ?? null;

/** Top left corner of a slot, in mm from the board's top left corner; add `board.origin` for the bed. */
export const slotOrigin = (board: Board, n: number): { x: number; y: number } => {
  const { cols } = slotGrid(board.widthMm, board.heightMm);

  if (cols === 0 || n < 1 || n > board.slots.length) throw new Error(`No slot ${n} on this board`);

  return {
    x: BOARD_MARGIN_MM + ((n - 1) % cols) * SLOT_SIZE_MM,
    y: BOARD_MARGIN_MM + Math.floor((n - 1) / cols) * SLOT_SIZE_MM,
  };
};

const withSlot = (board: Board, n: number, patch: Partial<Slot>): Board => ({
  ...board,
  slots: board.slots.map((s) => (s.n === n ? { ...s, ...patch } : s)),
});

export const useSlot = (board: Board, n: number, couponId: string): Board =>
  withSlot(board, n, { couponId, state: 'used' });

/** A slot that already carries something: passed over, and never offered again on this board. */
export const skipSlot = (board: Board, n: number): Board => withSlot(board, n, { state: 'skipped' });

/**
 * The slots the distance sensor cannot be brought over: the sensor sits beside the nozzle (`sensorOffset`), so
 * reading a slot's centre and its corners (5 mm inside it) takes the gantry to those points minus the offset,
 * and that has to stay within 0 .. `travel`. With no travel known, none is out of reach.
 */
export const unreachableSlots = (
  board: Board,
  travel: null | { x: number; y: number },
  sensorOffset: { x: number; y: number },
): number[] => {
  if (!travel) return [];

  const inset = 5;

  return board.slots
    .filter((s) => {
      const local = slotOrigin(board, s.n);
      const xs = [inset, SLOT_SIZE_MM - inset].map((d) => board.origin.x + local.x + d - sensorOffset.x);
      const ys = [inset, SLOT_SIZE_MM - inset].map((d) => board.origin.y + local.y + d - sensorOffset.y);

      return Math.min(...xs) < 0 || Math.min(...ys) < 0 || Math.max(...xs) > travel.x || Math.max(...ys) > travel.y;
    })
    .map((s) => s.n);
};

/**
 * The slots a coupon covers that is `span` slots wide and high and has its top left in slot `n`; null when it
 * would run off the board's grid. A coupon of one slot covers that slot.
 */
export const slotsCovered = (board: Board, n: number, span = 1): null | number[] => {
  const { cols, rows } = slotGrid(board.widthMm, board.heightMm);
  const col = (n - 1) % cols;
  const row = Math.floor((n - 1) / cols);

  if (n < 1 || cols === 0 || col + span > cols || row + span > rows) return null;

  const covered: number[] = [];

  for (let r = row; r < row + span; r += 1) for (let c = col; c < col + span; c += 1) covered.push(r * cols + c + 1);

  return covered;
};

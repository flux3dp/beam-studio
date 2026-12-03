import { BOARD_MARGIN_MM, SLOT_SIZE_MM } from '../constants';
import type { Board, Slot } from '../types';

/** How many slots fit a board, columns x rows, inside its margin. */
export const slotGrid = (widthMm: number, heightMm: number): { cols: number; rows: number } => ({
  cols: Math.max(0, Math.floor((widthMm - 2 * BOARD_MARGIN_MM) / SLOT_SIZE_MM)),
  rows: Math.max(0, Math.floor((heightMm - 2 * BOARD_MARGIN_MM) / SLOT_SIZE_MM)),
});

export const makeBoard = (index: number, widthMm: number, heightMm: number): Board => {
  const { cols, rows } = slotGrid(widthMm, heightMm);
  const slots: Slot[] = Array.from({ length: cols * rows }, (_, i) => ({ n: i + 1, state: 'free' }));

  return { heightMm, index, slots, widthMm };
};

/** The next slot a coupon goes to: the lowest free one, or null when the board is full. */
export const nextFreeSlot = (board: Board): null | number => board.slots.find((s) => s.state === 'free')?.n ?? null;

/**
 * Top left corner of a slot, in mm from the board's top left corner. The board sits at the bed's top left,
 * so adding where that corner is on the bed gives bed coordinates.
 */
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

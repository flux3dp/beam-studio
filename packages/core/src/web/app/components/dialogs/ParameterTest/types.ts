/**
 * Data of the HEXA G parameter test (docs/prd/hexa-ii-galvo/parameter-test.md § 8). One record per
 * machine x head x material; everything a coupon measured or a tester chose is kept, never derived twice.
 */
export type Head = 'GALVO_CO2' | 'GALVO_MOPA';

export type TestState = 'chosen' | 'invalid' | 'review' | 'skipped' | 'todo';

export type SlotState = 'free' | 'skipped' | 'used';

export interface Slot {
  couponId?: string;
  /** 1-based, row by row from the board's top left */
  n: number;
  state: SlotState;
}

export interface Board {
  heightMm: number;
  /**
   * Where the board's top left corner sits on the bed, in nozzle coordinates (mm). A galvo head only reaches
   * the part of the bed its module offset leaves it, so the board cannot simply go into the bed's corner.
   */
  origin: { x: number; y: number };
  /** 1 for the first board of the record; a new board resets the slots */
  index: number;
  slots: Slot[];
  widthMm: number;
}

export interface Cell {
  /** column letter + row number, as printed on the coupon: 'C3' */
  id: string;
  /** parameter key -> value this cell was engraved with */
  values: Record<string, number>;
}

export interface FocusRecord {
  attempts: Array<{ at: string; readingMm: number }>;
  /** distance read over the slot centre after the accepted focus */
  centerMm: number;
  /** top left, top right, bottom left, bottom right of the slot */
  cornersMm: number[];
  targetMm: number;
  zAtFocus: number;
}

export interface RunRecord {
  abortReason?: string;
  /** how far the platform should have dropped for the head's focus: module focus - nozzle focus */
  expectedDropMm: number;
  readingAtWorkMm?: number;
  state: 'aborted' | 'done';
  zAtWork?: number;
}

export interface Judgement {
  acceptable: string[];
  best: null | string;
  note?: string;
  reasons: string[];
  /** "cannot tell": handed to the person in charge, never turned into a value */
  unsure: boolean;
}

export interface Coupon {
  cells: Cell[];
  /** parameter keys on the column and row axes */
  colKey: string;
  finishedAt?: string;
  focus?: FocusRecord;
  id: string;
  judgement?: Judgement;
  photos: { machine: Array<{ exposure: number; file: string }>; phone: null | string };
  rowKey: string;
  run?: RunRecord;
  slot: number;
  startedAt: string;
  testId: string;
}

export interface TestEntry {
  coupons: string[];
  /** set when the test is skipped: the value(s) used instead of measuring */
  fixedValues?: Record<string, number>;
  state: TestState;
}

export interface ParameterValue {
  /** every stretch of acceptable values, never merged across a cell that was not acceptable */
  ranges?: Array<[number, number]>;
  /** coupon id, or where a value that was not measured came from */
  source: string;
  value: number;
}

export interface TestRecord {
  board: Board;
  coupons: Record<string, Coupon>;
  createdAt: string;
  head: Head;
  id: string;
  machine: { model: string; name: string; uuid: string };
  material: { name: string; thicknessMm: number };
  parameters: Record<string, ParameterValue>;
  tests: Record<string, TestEntry>;
  version: 1;
}

import type { TestRecord } from '../types';

/**
 * Test ids as they were before 2026-12-04, when the wait after a park was put in as 2-1 and the tests after
 * it moved down by one. Applied highest first, so that no id is renamed twice.
 */
const RENUMBERED: Array<[string, string]> = [
  ['2-3', '2-4'],
  ['2-2', '2-3'],
  ['2-1', '2-2'],
  ['2-0b', '2-1'],
];

/**
 * Brings a record's test ids up to date. A coupon keeps its own id (its files are named after it), so an older
 * coupon's id may start with the number its test had then; `testId` is what says which test it belongs to.
 */
export const migrateNumbering = (record: TestRecord): TestRecord => {
  if (record.numbering === 2) return record;

  const rename = (id: string): string => RENUMBERED.find(([from]) => from === id)?.[1] ?? id;

  return {
    ...record,
    coupons: Object.fromEntries(Object.entries(record.coupons).map(([id, coupon]) => [id, { ...coupon, testId: rename(coupon.testId) }])),
    numbering: 2,
    tests: Object.fromEntries(Object.entries(record.tests).map(([id, entry]) => [rename(id), entry])),
  };
};

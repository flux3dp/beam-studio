import type { TestRecord } from '../types';

import { migrateNumbering } from './migrate';

const record = (tests: string[], numbering?: 2): TestRecord =>
  ({
    coupons: Object.fromEntries(tests.map((t) => [`${t}-b1s1`, { id: `${t}-b1s1`, testId: t }])),
    numbering,
    tests: Object.fromEntries(tests.map((t) => [t, { coupons: [`${t}-b1s1`], state: 'todo' }])),
  }) as unknown as TestRecord;

describe('test parameter test record numbering', () => {
  test('the stage 2 tests move down by one, once', () => {
    const migrated = migrateNumbering(record(['1-1', '2-0', '2-0b', '2-1', '2-2', '2-3']));

    expect(Object.keys(migrated.tests).sort()).toEqual(['1-1', '2-0', '2-1', '2-2', '2-3', '2-4']);
    // coupons keep their ids and say which test they are of now
    expect(migrated.coupons['2-1-b1s1'].testId).toBe('2-2');
    expect(migrated.coupons['2-0b-b1s1'].testId).toBe('2-1');
    expect(migrated.tests['2-2'].coupons).toEqual(['2-1-b1s1']);
    expect(migrateNumbering(migrated)).toBe(migrated);
  });

  test('a record made under the new numbers is left alone', () => {
    const current = record(['2-1', '2-2'], 2);

    expect(migrateNumbering(current)).toBe(current);
  });
});

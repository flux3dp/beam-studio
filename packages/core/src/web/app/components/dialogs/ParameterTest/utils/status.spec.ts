import type { TestRecord } from '../types';

import { testsOf, testStatus } from './status';

const makeRecord = (head: TestRecord['head'], tests: TestRecord['tests'] = {}): TestRecord =>
  ({ head, tests }) as TestRecord;

describe('test parameter test status', () => {
  test('a head lists only the tests that apply to it', () => {
    const co2 = testsOf(makeRecord('GALVO_CO2')).map((t) => t.id);
    const mopa = testsOf(makeRecord('GALVO_MOPA')).map((t) => t.id);

    expect(co2).not.toContain('1-2');
    expect(co2).toEqual(expect.arrayContaining(['2-0', '2-1', '2-2', '2-3', '2-4']));
    expect(mopa).toContain('1-2');
    expect(mopa).toEqual(expect.arrayContaining(['2-1', '2-2']));
    expect(mopa).not.toContain('2-3');
    expect(mopa).not.toContain('2-4');
    expect(() => testStatus(makeRecord('GALVO_MOPA'), '2-3')).toThrow('does not apply');
  });

  test('a test without a coupon yet is unavailable, unless it was skipped', () => {
    expect(testStatus(makeRecord('GALVO_CO2'), '0-1')).toBe('unavailable');
    expect(testStatus(makeRecord('GALVO_CO2', { '0-1': { coupons: [], state: 'skipped' } }), '0-1')).toBe('skipped');
  });

  test('an available test shows its own state; tests not built yet hold nothing back', () => {
    expect(testStatus(makeRecord('GALVO_CO2'), '1-1')).toBe('todo');
    expect(testStatus(makeRecord('GALVO_CO2', { '1-1': { coupons: [], state: 'review' } }), '1-1')).toBe('review');
    expect(testStatus(makeRecord('GALVO_CO2', { '1-1': { coupons: [], state: 'invalid' } }), '1-1')).toBe('invalid');
  });

  test('an optional test (1-3) does not hold the next stage back; a required one does', () => {
    const settled = { coupons: [], state: 'chosen' } as const;

    expect(testStatus(makeRecord('GALVO_CO2', { '1-1': settled }), '2-1')).toBe('locked');
    expect(testStatus(makeRecord('GALVO_CO2', { '1-1': settled, '1-4': settled }), '2-1')).toBe('todo');
    expect(testStatus(makeRecord('GALVO_CO2', { '1-3': settled, '1-4': settled }), '2-1')).toBe('locked');
  });
});

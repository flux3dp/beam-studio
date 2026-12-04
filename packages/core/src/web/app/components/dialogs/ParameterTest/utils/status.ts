import { TESTS } from '../constants';
import type { TestDefinition } from '../constants';
import type { TestRecord, TestState } from '../types';

export type TestStatus = 'locked' | 'unavailable' | TestState;

/** The tests of a record, in order: those of its head only. */
export const testsOf = (record: Pick<TestRecord, 'head'>): TestDefinition[] =>
  TESTS.filter((t) => t.heads.includes(record.head));

/** A test no longer holds the next stage back once it has an answer, a pending review, or was skipped. */
const isSettled = (state: TestState | undefined): boolean => state === 'chosen' || state === 'review' || state === 'skipped';

/**
 * What a test's row shows. A stage unlocks when every test of the stages before it is settled; tests whose
 * coupon does not exist yet hold nothing back, or nothing after them could ever be reached, and neither do
 * optional ones.
 */
export const testStatus = (record: TestRecord, testId: string): TestStatus => {
  const tests = testsOf(record);
  const test = tests.find((t) => t.id === testId);

  if (!test) throw new Error(`Test ${testId} does not apply to ${record.head}`);

  const state = record.tests[testId]?.state ?? 'todo';

  if (state === 'skipped') return 'skipped';

  if (!test.available) return 'unavailable';

  const locked = tests.some((t) => t.stage < test.stage && t.available && !t.optional && !isSettled(record.tests[t.id]?.state));

  return locked ? 'locked' : state;
};

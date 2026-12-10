import { makeRecord } from './__fixtures__/makeRecord';
import { getLastJob, groupRecords } from './grouping';

const otherMachine = {
  model: 'fbm2',
  name: 'Lab beamo',
  serial: 'FAKESERIAL02',
  uuid: 'fake-uuid-02',
  version: '5.0.0',
};

describe('groupRecords', () => {
  const records = [
    makeRecord({ id: 'H-1', name: 'Class badge.beam', sentAt: 10, sourceKey: 'file:/fake/badge.beam' }),
    makeRecord({ id: 'H-2', name: 'Class badge.beam', sentAt: 20, sourceKey: 'file:/fake/badge.beam' }),
    // the same name without a stable identity: not the same design
    makeRecord({ id: 'H-3', name: 'Class badge.beam', sentAt: 30 }),
    makeRecord({ groupKey: 'H-3', id: 'H-4', parentRunId: 'H-3', sentAt: 40 }),
    makeRecord({ id: 'H-5', machine: otherMachine, sentAt: 50 }),
    makeRecord({ id: 'H-staged', sentAt: undefined, staged: true }),
  ];

  test('groups by stable source or resend lineage, newest first; staged sends stay private', () => {
    const groups = groupRecords(records);

    expect(groups.map(({ key, runs }) => [key, runs.map(({ id }) => id)])).toEqual([
      ['H-5', ['H-5']],
      ['H-3', ['H-4', 'H-3']],
      ['file:/fake/badge.beam', ['H-2', 'H-1']],
    ]);
  });

  test('the machine filter shows the same records as the global view, for one machine', () => {
    expect(groupRecords(records, 'FAKESERIAL02').map(({ key }) => key)).toEqual(['H-5']);
    expect(groupRecords(records, 'FAKESERIAL01').flatMap(({ runs }) => runs.map(({ id }) => id))).toEqual([
      'H-4',
      'H-3',
      'H-2',
      'H-1',
    ]);
  });
});

describe('getLastJob', () => {
  const records = [makeRecord({ id: 'H-1' })];

  test('is the pointed dispatch, whatever it was', () => {
    expect(getLastJob('FAKESERIAL01', { historyOff: false, pointers: { FAKESERIAL01: 'H-1' }, records })).toEqual({
      kind: 'found',
      record: records[0],
    });
  });

  test('says why there is none instead of picking an older one', () => {
    expect(getLastJob('FAKESERIAL01', { historyOff: false, pointers: { FAKESERIAL01: 'H-gone' }, records })).toEqual({
      kind: 'removed',
    });
    expect(getLastJob('FAKESERIAL01', { historyOff: false, pointers: {}, records })).toEqual({ kind: 'none' });
    expect(getLastJob('FAKESERIAL01', { historyOff: true, pointers: { FAKESERIAL01: 'H-1' }, records })).toEqual({
      kind: 'off',
    });
  });
});

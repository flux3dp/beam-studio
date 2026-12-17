import { beginProgress, closeProgress, observeProgress, readJobProgress, snapshotProgress } from './jobProgress';

test('keeps the first and latest sample within a bounded per-device history', () => {
  beginProgress('one', 'private', 1000);

  for (let i = 0; i < 500; i += 1) {
    observeProgress('one', 'private', 'running', 'monitor', i / 500, (i + 1) * 30_000);
  }

  beginProgress('two', 'other', 2000);

  const trace = snapshotProgress('one')!;

  expect(snapshotProgress()).toBeUndefined();
  expect(trace.samples).toHaveLength(32);
  expect(trace.samples[0].percent).toBe(0);
  expect(trace.samples.at(-1)?.percent).toBe(99.8);
  expect(JSON.stringify(trace)).not.toMatch(/private|one/);
  expect(snapshotProgress('two')?.samples).toHaveLength(0);

  observeProgress('two', 'other', 'alarm', 'monitor', Number.NaN, 2001);
  expect(snapshotProgress('two')?.samples[0]).toMatchObject({ percent: undefined, status: 'alarm' });
  closeProgress('two', 'other');
  expect(snapshotProgress('two')).toBeUndefined();
});

test('drops invalid diagnostics and strips unknown fields from external reports', () => {
  const sample = { at: 2, percent: 71, source: 'monitor', status: 'running' };
  const trace = { acceptedAt: 1, samples: [sample], status: 'running' };

  expect(readJobProgress({ ...trace, name: 'secret', samples: [{ ...sample, file: 'secret' }] })).toEqual(trace);

  for (const input of [
    null,
    {},
    { ...trace, status: 'secret' },
    { ...trace, endedAt: Infinity },
    { ...trace, samples: Array(33).fill(sample) },
    { ...trace, samples: [null] },
    { ...trace, samples: [{ ...sample, source: 'secret' }] },
    { ...trace, samples: [{ ...sample, percent: 110 }] },
  ]) {
    expect(readJobProgress(input)).toBeUndefined();
  }
});

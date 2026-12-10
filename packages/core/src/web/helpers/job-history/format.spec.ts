import { makeRecord } from './__fixtures__/makeRecord';
import {
  formatClock,
  formatCount,
  getDisplayName,
  getElapsedSeconds,
  getLayerStrip,
  getMachineLabel,
  getMachineTitle,
  getStatusLabel,
} from './format';

const benchB = makeRecord().machine;
const namesake = { ...benchB, model: 'fbm2', serial: 'FAKESERIAL99', uuid: 'fake-uuid-99' };

describe('job history format', () => {
  test('hides the source extension, never the name', () => {
    expect(getDisplayName('Coaster.beam')).toBe('Coaster');
    expect(getDisplayName('Coaster.v2.bvg')).toBe('Coaster.v2');
    expect(getDisplayName('')).toBe('Untitled');
  });

  test('uses the persisted names under the user-facing ones', () => {
    expect(getStatusLabel({ status: 'aborted' })).toBe('Stopped');
    expect(getStatusLabel({ status: 'disconnected' })).toBe('Outcome unknown');
    expect(getStatusLabel({ status: 'completed' })).toBe('Completed');
  });

  test('counts with singular and plural', () => {
    expect(formatCount(1, 'run_count')).toBe('1 run');
    expect(formatCount(2, 'run_count')).toBe('2 runs');
    expect(formatCount(7, 'layer_count')).toBe('7 layers');
  });

  test('shows six layer colours and how many more; nothing when the layers are unknown', () => {
    const layers = Array.from({ length: 8 }, (_, i) => ({ color: `#00000${i}`, name: `L${i}` }));

    expect(getLayerStrip(layers)).toEqual({ dots: layers.slice(0, 6), overflow: 2 });
    expect(getLayerStrip(undefined)).toBeNull();
    expect(getLayerStrip([])).toBeNull();
  });

  test('tells same-name machines apart by model and serial end, only when needed', () => {
    expect(getMachineLabel(benchB, [benchB])).toBe('Bench B');
    expect(getMachineLabel(benchB, [benchB, namesake])).toBe('Bench B · Beambox II · …AL01');
    expect(getMachineTitle(benchB, [benchB])).toBe('Bench B · Beambox II');
    expect(getMachineTitle(namesake, [benchB, namesake])).toBe('Bench B · beamo II · …AL99');
  });

  test('elapsed needs both observed boundaries and includes pauses', () => {
    expect(getElapsedSeconds({ endedAt: 181_000, startedAt: 1_000 })).toBe(180);
    expect(getElapsedSeconds({ endedAt: undefined, startedAt: 1_000 })).toBeNull();
    expect(getElapsedSeconds({ endedAt: 5_000, startedAt: undefined })).toBeNull();
  });

  test('clock durations', () => {
    expect(formatClock(405)).toBe('06:45');
    expect(formatClock(3723)).toBe('1:02:03');
  });
});

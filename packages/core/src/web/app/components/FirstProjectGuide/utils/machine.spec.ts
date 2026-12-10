import { isSameMachine } from './machine';

const machine = { model: 'fbm1' as const, name: 'Lab A', serial: 'FAKE000001', uuid: 'fake-uuid-a' };

describe('isSameMachine', () => {
  test('matches by serial when both have a real one', () => {
    expect(isSameMachine(machine, { serial: 'FAKE000001', uuid: 'another-uuid' })).toBe(true);
    expect(isSameMachine(machine, { serial: 'FAKE000002', uuid: 'fake-uuid-a' })).toBe(false);
  });

  test('falls back to the UUID when a serial is missing or the placeholder', () => {
    expect(isSameMachine({ ...machine, serial: 'XXXXXXXXXX' }, { serial: 'FAKE000009', uuid: 'fake-uuid-a' })).toBe(
      true,
    );
    expect(isSameMachine(machine, { serial: '', uuid: 'fake-uuid-a' })).toBe(true);
    expect(isSameMachine(machine, { serial: '', uuid: 'fake-uuid-b' })).toBe(false);
  });

  test('never matches without both sides or without any identity', () => {
    expect(isSameMachine(null, { serial: 'FAKE000001' })).toBe(false);
    expect(isSameMachine(machine, null)).toBe(false);
    expect(isSameMachine({ model: 'fbm1', name: 'Lab A' }, { serial: '', uuid: '' })).toBe(false);
  });
});

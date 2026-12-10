import { checklistKeyOf, maintenanceKeyFor, serialOfKey, serialSuffixOfKey, uuidOfKey } from './identity';

const device = (serial: string, uuid: string) => ({ serial, uuid });

describe('checklistKeyOf', () => {
  test('prefers a meaningful serial', () => {
    expect(checklistKeyOf(device('FAKESN0001', 'fake-uuid-1'))).toBe('serial:FAKESN0001');
  });

  test('falls back to a namespaced genuine UUID', () => {
    expect(checklistKeyOf(device('', 'fake-uuid-1'))).toBe('uuid:fake-uuid-1');
    expect(checklistKeyOf(device('XXXXXXXXXX', 'fake-uuid-1'))).toBe('uuid:fake-uuid-1');
  });

  test('rejects missing and placeholder identities', () => {
    expect(checklistKeyOf(device('XXXXXXXXXX', ''))).toBeNull();
    expect(checklistKeyOf(device('', '00000000-0000-0000-0000-000000000000'))).toBeNull();
    expect(checklistKeyOf(device('  ', ''))).toBeNull();
    expect(checklistKeyOf(null)).toBeNull();
  });
});

describe('maintenanceKeyFor', () => {
  test('uses the serial of a serial key', () => {
    expect(maintenanceKeyFor('serial:FAKESN0001')).toBe('FAKESN0001');
  });

  test('uses the UUID only when the live machine reports no serial at all', () => {
    expect(maintenanceKeyFor('uuid:fake-uuid-1', device('', 'fake-uuid-1'))).toBe('fake-uuid-1');
    // maintenance would key a placeholder-serial machine by the placeholder, shared by every such machine
    expect(maintenanceKeyFor('uuid:fake-uuid-1', device('XXXXXXXXXX', 'fake-uuid-1'))).toBeUndefined();
    // offline: the key alone cannot tell
    expect(maintenanceKeyFor('uuid:fake-uuid-1')).toBeUndefined();
  });
});

test('serialSuffixOfKey', () => {
  expect(serialSuffixOfKey('serial:FAKESN0001')).toBe('0001');
  expect(serialSuffixOfKey('uuid:fake-uuid-1')).toBeUndefined();
});

test('serialOfKey and uuidOfKey give the identity behind a key', () => {
  expect(serialOfKey('serial:FAKESN0001')).toBe('FAKESN0001');
  expect(uuidOfKey('serial:FAKESN0001')).toBeUndefined();
  expect(uuidOfKey('uuid:fake-uuid-1')).toBe('fake-uuid-1');
  expect(serialOfKey('uuid:fake-uuid-1')).toBeUndefined();
});

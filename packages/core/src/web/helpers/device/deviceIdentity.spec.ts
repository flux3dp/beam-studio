import { getDeviceIdentityParts, getDeviceTransport, getFirmwareLabel } from './deviceIdentity';

describe('test deviceIdentity', () => {
  test('a network machine of a known model', () => {
    expect(getDeviceIdentityParts({ ipaddr: '192.0.2.10', model: 'fbm2' })).toEqual({
      address: '192.0.2.10',
      model: 'beamo II',
    });
    expect(getDeviceTransport({ ipaddr: '192.0.2.10', model: 'fbm2' })).toBe('network');
  });

  test('USB addresses and Promark show USB', () => {
    expect(getDeviceIdentityParts({ ipaddr: '10.55.0.1', model: 'fbm1' })).toEqual({ address: 'USB', model: 'beamo' });
    expect(getDeviceIdentityParts({ ipaddr: '10.55.0.17', model: 'ado1' })).toEqual({ address: 'USB', model: 'Ador' });
    expect(getDeviceIdentityParts({ ipaddr: '', model: 'fpm1' })).toEqual({ address: 'USB', model: 'Promark' });
    expect(getDeviceTransport({ ipaddr: '10.55.0.1', model: 'fbm1' })).toBe('usb');
  });

  test('a Swiftray machine reports its own connection type', () => {
    const beamGo = { ipaddr: '', model: 'fbg1', source: 'swiftray' } as const;

    expect(getDeviceTransport({ ...beamGo, connectionType: 'USB' })).toBe('usb');
    expect(getDeviceTransport({ ...beamGo, connectionType: 'Wifi' })).toBe('network');
    // an older Swiftray that does not report it
    expect(getDeviceTransport({ ...beamGo, model: 'fpm1' })).toBe('usb');
  });

  test('an unknown model is left out, never the beamo fallback', () => {
    expect(getDeviceIdentityParts({ ipaddr: '192.0.2.10', model: 'fxyz' as any })).toEqual({ address: '192.0.2.10' });
  });

  test('IPv6 is kept', () => {
    expect(getDeviceIdentityParts({ ipaddr: 'fe80::1', model: 'fbb2' })).toEqual({
      address: 'fe80::1',
      model: 'Beambox II',
    });
  });

  test.each(['', '0.0.0.0', '::', 'port-1234', 'abc', undefined])('unusable address %p is left out', (ipaddr) => {
    expect(getDeviceIdentityParts({ ipaddr: ipaddr as string, model: 'fbm1' })).toEqual({ model: 'beamo' });
    expect(getDeviceTransport({ ipaddr: ipaddr as string, model: 'fbm1' })).toBeUndefined();
  });
});

describe('test getFirmwareLabel', () => {
  test.each([
    ['6.5.7', 'v6.5.7'],
    ['v6.5.7', 'v6.5.7'],
    [' 6.5.7-beta ', 'v6.5.7-beta'],
    ['', undefined],
    ['unknown', undefined],
    [undefined, undefined],
  ])('%p -> %p', (version, expected) => {
    expect(getFirmwareLabel(version)).toBe(expected);
  });
});

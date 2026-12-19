import { act, renderHook } from '@testing-library/react';

import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { isListedDevice, useDeviceList } from './useDeviceList';

const mockRegister = jest.fn();
const mockUnregister = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { register: (...args: unknown[]) => mockRegister(...args) },
}));

const PLACEHOLDER = 'XXXXXXXXXX';

const device = (overrides: Partial<IDeviceInfo>): IDeviceInfo =>
  ({
    ipaddr: '192.0.2.10',
    model: 'fbb2',
    name: 'machine',
    serial: 'SN-1',
    uuid: 'uuid-1',
    ...overrides,
  }) as IDeviceInfo;

const real = device({});
const unidentified = device({ name: 'unidentified', serial: PLACEHOLDER, uuid: 'uuid-2' });
const emulated = device({ ipaddr: '127.0.0.1', name: 'Virtual Beambox II', serial: PLACEHOLDER, uuid: 'uuid-3' });

const discover = (devices: IDeviceInfo[]) => act(() => mockRegister.mock.calls[0][1](devices));

describe('useDeviceList', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockRegister.mockReturnValue(mockUnregister);
  });

  test('drops a placeholder serial found on the network', () => {
    const { result } = renderHook(() => useDeviceList('test'));

    discover([real, unidentified]);
    expect(result.current).toEqual([real]);
  });

  test('lists a placeholder serial at the loopback address, where only an emulated machine answers', () => {
    const { result } = renderHook(() => useDeviceList('test'));

    discover([real, unidentified, emulated]);
    expect(result.current).toEqual([real, emulated]);
  });

  test('still applies the extra filter to an emulated machine', () => {
    const { result } = renderHook(() => useDeviceList('test', { filter: ({ model }) => model !== 'fbb2' }));

    discover([emulated, device({ ipaddr: '127.0.0.1', model: 'ado1', serial: PLACEHOLDER, uuid: 'uuid-4' })]);
    expect(result.current.map(({ uuid }) => uuid)).toEqual(['uuid-4']);
  });

  test('unregisters from discovery on unmount', () => {
    const { unmount } = renderHook(() => useDeviceList('test'));

    expect(mockRegister).toHaveBeenCalledWith('test', expect.any(Function));
    unmount();
    expect(mockUnregister).toHaveBeenCalledTimes(1);
  });
});

test.each([
  ['a real serial on the network', real, true],
  ['a real serial at the loopback address', device({ ipaddr: '127.0.0.1' }), true],
  ['a placeholder serial on the network', unidentified, false],
  ['a placeholder serial over USB, which has no address', device({ ipaddr: '', serial: PLACEHOLDER }), false],
  ['a placeholder serial at the loopback address', emulated, true],
])('isListedDevice: %s', (_, target, expected) => {
  expect(isListedDevice(target)).toBe(expected);
});

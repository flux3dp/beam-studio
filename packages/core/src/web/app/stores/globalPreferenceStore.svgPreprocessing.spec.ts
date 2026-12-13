import { TabEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';

jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/implementations/communicator');
jest.mock('@core/implementations/storage', () => {
  const values = new Map<string, unknown>([['beambox-preference', { show_rulers: true }]]);

  return {
    get: (key: string) => (values.get(key) == null ? undefined : structuredClone(values.get(key))),
    set: jest.fn((key, value) => values.set(key, value)),
  };
});

import { useGlobalPreferenceStore } from './globalPreferenceStore';

test('upgrades default on and a manual opt-out reaches desktop siblings', () => {
  expect(useGlobalPreferenceStore.getState()['svg-preprocessing']).toBe(true);
  expect(storage.get('beambox-preference')['svg-preprocessing']).toBe(true);
  useGlobalPreferenceStore.getState().update({ 'svg-preprocessing': false });
  expect(storage.get('beambox-preference')['svg-preprocessing']).toBe(false);
  expect(communicator.send).toHaveBeenCalledWith(TabEvents.GlobalPreferenceChanged, 'svg-preprocessing', false);

  const receive = jest
    .mocked(communicator.on)
    .mock.calls.find(([event]) => event === TabEvents.GlobalPreferenceChanged)![1];

  jest.clearAllMocks();
  receive(null, 'svg-preprocessing', true);
  expect(useGlobalPreferenceStore.getState()['svg-preprocessing']).toBe(true);
  expect(storage.set).not.toHaveBeenCalled();
  expect(communicator.send).not.toHaveBeenCalled();
});

test('browser storage events change only this switch and never write back', () => {
  useGlobalPreferenceStore.setState({ 'svg-preprocessing': false });
  storage.set('beambox-preference', { ...storage.get('beambox-preference'), 'svg-preprocessing': true });
  jest.clearAllMocks();
  window.dispatchEvent(new StorageEvent('storage', { key: 'active-lang' }));
  expect(useGlobalPreferenceStore.getState()['svg-preprocessing']).toBe(false);
  window.dispatchEvent(new StorageEvent('storage', { key: 'beambox-preference' }));
  expect(useGlobalPreferenceStore.getState()['svg-preprocessing']).toBe(true);
  expect(storage.set).not.toHaveBeenCalled();
  expect(communicator.send).not.toHaveBeenCalled();
});

test('a failed opt-in cannot update the UI or broadcast success', () => {
  useGlobalPreferenceStore.setState({ 'svg-preprocessing': false });
  jest.clearAllMocks();
  jest.mocked(storage.set).mockImplementationOnce(() => {
    throw new Error('read only');
  });
  expect(() => useGlobalPreferenceStore.getState().set('svg-preprocessing', true)).toThrow('read only');
  expect(useGlobalPreferenceStore.getState()['svg-preprocessing']).toBe(false);
  expect(communicator.send).not.toHaveBeenCalled();
});

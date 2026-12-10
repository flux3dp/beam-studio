import { TabEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';

jest.mock('@core/implementations/communicator');
jest.mock('@core/implementations/storage', () => {
  const values = new Map();

  return { get: (key: string) => values.get(key), set: jest.fn((key, value) => values.set(key, value)) };
});

import { useGlobalPreferenceStore } from './globalPreferenceStore';

test('the layer colour bar is on until turned off, persists and follows other tabs without echoing', () => {
  const receive = jest
    .mocked(communicator.on)
    .mock.calls.find(([event]) => event === TabEvents.GlobalPreferenceChanged)![1];

  // nothing stored: on, and reading the default writes nothing
  expect(useGlobalPreferenceStore.getState().layer_color_bar).toBe(true);
  expect(storage.get('beambox-preference')?.layer_color_bar).toBeUndefined();

  useGlobalPreferenceStore.getState().set('layer_color_bar', false);
  expect(useGlobalPreferenceStore.getState().layer_color_bar).toBe(false);
  expect(storage.get('beambox-preference')).toMatchObject({ layer_color_bar: false });
  expect(communicator.send).toHaveBeenCalledWith(TabEvents.GlobalPreferenceChanged, 'layer_color_bar', false);

  jest.clearAllMocks();
  receive(null, 'layer_color_bar', true);
  expect(useGlobalPreferenceStore.getState().layer_color_bar).toBe(true);
  expect(storage.set).not.toHaveBeenCalled();
  expect(communicator.send).not.toHaveBeenCalled();
});

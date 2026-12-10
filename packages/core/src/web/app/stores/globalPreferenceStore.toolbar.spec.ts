import { TabEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';

jest.mock('@core/implementations/communicator');
jest.mock('@core/implementations/storage', () => {
  const values = new Map();

  return { get: (key: string) => values.get(key), set: jest.fn((key, value) => values.set(key, value)) };
});

import { useGlobalPreferenceStore } from './globalPreferenceStore';

test('toolbar preferences migrate, persist and synchronize without echoing to the sender', () => {
  const receive = jest
    .mocked(communicator.on)
    .mock.calls.find(([event]) => event === TabEvents.GlobalPreferenceChanged)![1];

  expect(useGlobalPreferenceStore.getState()).toMatchObject({ arrange_buttons: true, standard_toolbar: false });
  useGlobalPreferenceStore.getState().set('standard_toolbar', true);
  expect(storage.get('beambox-preference')).toMatchObject({ standard_toolbar: true });
  expect(communicator.send).toHaveBeenCalledWith(TabEvents.GlobalPreferenceChanged, 'standard_toolbar', true);
  jest.clearAllMocks();
  receive(null, 'arrange_buttons', false);
  expect(useGlobalPreferenceStore.getState().arrange_buttons).toBe(false);
  expect(storage.set).not.toHaveBeenCalled();
  expect(communicator.send).not.toHaveBeenCalled();
});

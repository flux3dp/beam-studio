import { TabEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';

jest.mock('@core/helpers/is-web', () => () => true);
jest.mock('@core/implementations/communicator');
jest.mock('@core/implementations/storage', () => {
  const values = new Map();

  return { get: (key: string) => values.get(key), set: jest.fn((key, value) => values.set(key, value)) };
});

import { useGlobalPreferenceStore } from './globalPreferenceStore';

const resize = (width: number, height: number) => {
  Object.assign(window, { innerHeight: height, innerWidth: width });
  window.dispatchEvent(new Event('resize'));
};

const { innerHeight, innerWidth } = window;
const initialPreference = { ...storage.get('beambox-preference') };

beforeEach(() => {
  storage.set('beambox-preference', { ...initialPreference });
  resize(1280, 800);
  useGlobalPreferenceStore.getState().reload();
});

afterEach(() => resize(innerWidth, innerHeight));

test('an unset web preference follows the viewport without saving a choice', () => {
  expect(useGlobalPreferenceStore.getState().standard_toolbar).toBe(true);
  resize(768, 1024);
  expect(useGlobalPreferenceStore.getState().standard_toolbar).toBe(false);
  resize(1024, 768);
  expect(useGlobalPreferenceStore.getState().standard_toolbar).toBe(true);
  resize(390, 844);
  expect(useGlobalPreferenceStore.getState().standard_toolbar).toBe(false);
  expect(storage.get('beambox-preference').standard_toolbar).toBeUndefined();
});

test('explicitly enabling the toolbar in portrait survives resize and reload', () => {
  resize(768, 1024);
  useGlobalPreferenceStore.getState().set('standard_toolbar', true);
  resize(1024, 768);
  resize(768, 1024);
  useGlobalPreferenceStore.getState().reload();
  expect(useGlobalPreferenceStore.getState().standard_toolbar).toBe(true);
});

test('toolbar preferences migrate, persist and synchronize without echoing to the sender', () => {
  const receive = jest
    .mocked(communicator.on)
    .mock.calls.find(([event]) => event === TabEvents.GlobalPreferenceChanged)![1];

  expect(useGlobalPreferenceStore.getState()).toMatchObject({ arrange_buttons: true, standard_toolbar: true });
  useGlobalPreferenceStore.getState().set('standard_toolbar', false);
  expect(storage.get('beambox-preference')).toMatchObject({ standard_toolbar: false });
  expect(communicator.send).toHaveBeenCalledWith(TabEvents.GlobalPreferenceChanged, 'standard_toolbar', false);
  resize(768, 1024);
  resize(1280, 800);
  expect(useGlobalPreferenceStore.getState().standard_toolbar).toBe(false);
  useGlobalPreferenceStore.getState().reload();
  expect(useGlobalPreferenceStore.getState().standard_toolbar).toBe(false);
  jest.clearAllMocks();
  receive(null, 'arrange_buttons', false);
  expect(useGlobalPreferenceStore.getState().arrange_buttons).toBe(false);
  expect(storage.set).not.toHaveBeenCalled();
  expect(communicator.send).not.toHaveBeenCalled();
});

const mockGet = jest.fn();

jest.mock('@core/implementations/storage', () => ({ get: (...args: any[]) => mockGet(...args) }));

const mockSetStorage = jest.fn();

jest.mock('@core/app/stores/storageStore', () => ({ setStorage: (...args: any[]) => mockSetStorage(...args) }));

const mockPreference: Record<string, any> = {};
const mockUpdate = jest.fn();

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ ...mockPreference, update: mockUpdate }) },
}));

import { useSettingStore } from './useSettingStore';

describe('useSettingStore.getConfig', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSettingStore.getState().resetChanges();
  });

  test('unset key with a default: writes and returns the default', () => {
    mockGet.mockReturnValue(undefined);

    expect(useSettingStore.getState().getConfig('enable-sentry')).toBe(false);
    expect(mockSetStorage).toHaveBeenCalledWith('enable-sentry', false);
  });

  test('unset key without a default: returns undefined and writes nothing', () => {
    mockGet.mockReturnValue(null);

    expect(useSettingStore.getState().getConfig('error-report-upload')).toBeUndefined();
    expect(mockSetStorage).not.toHaveBeenCalled();
  });

  test('stored value wins over the default', () => {
    mockGet.mockReturnValue('never');

    expect(useSettingStore.getState().getConfig('error-report-upload')).toBe('never');
    expect(mockSetStorage).not.toHaveBeenCalled();
  });
});

describe('useSettingStore.hasChanges', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSettingStore.getState().resetChanges();
    mockGet.mockImplementation((key: string) => ({ auto_connect: true, 'poke-ip-addr': '192.168.1.1' })[key]);
    mockPreference['default-borderless'] = false;
    mockPreference['module-offsets'] = { ado1: { a: [1, 2] } };
  });

  test('nothing staged is no change', () => {
    expect(useSettingStore.getState().hasChanges()).toBe(false);
  });

  test('a value changed and changed back is no change', () => {
    const { setConfig, setPreference } = useSettingStore.getState();

    setConfig('auto_connect', false);
    setPreference('default-borderless', true);
    expect(useSettingStore.getState().hasChanges()).toBe(true);

    setConfig('auto_connect', true);
    setPreference('default-borderless', false);
    expect(useSettingStore.getState().hasChanges()).toBe(false);
  });

  test('objects are compared by value', () => {
    useSettingStore.getState().setPreference('module-offsets', { ado1: { a: [1, 2] } } as any);
    expect(useSettingStore.getState().hasChanges()).toBe(false);
    useSettingStore.getState().setPreference('module-offsets', { ado1: { a: [1, 3] } } as any);
    expect(useSettingStore.getState().hasChanges()).toBe(true);
  });

  test('an invalid IP in the draft is a change', () => {
    useSettingStore.getState().setIpDraft([{ error: true, id: 'a', value: 'x' }]);
    expect(useSettingStore.getState().hasChanges()).toBe(true);
  });
});

describe('useSettingStore.updateToStorage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSettingStore.getState().resetChanges();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('writes preferences first, then each config key, and clears what was written', () => {
    const { setConfig, setPreference } = useSettingStore.getState();

    setPreference('default-borderless', true);
    setConfig('auto_connect', false);
    setConfig('guessing_poke', false);

    expect(useSettingStore.getState().updateToStorage()).toEqual({ failedKeys: [] });
    expect(mockUpdate).toHaveBeenCalledWith({ 'default-borderless': true });
    expect(mockUpdate.mock.invocationCallOrder[0]).toBeLessThan(mockSetStorage.mock.invocationCallOrder[0]);
    expect(mockSetStorage).toHaveBeenNthCalledWith(1, 'auto_connect', false);
    expect(mockSetStorage).toHaveBeenNthCalledWith(2, 'guessing_poke', false);
    expect(useSettingStore.getState().configChanges).toEqual({});
    expect(useSettingStore.getState().beamboxPreferenceChanges).toEqual({});
  });

  test('a failed key stays staged and is the only one written on retry', () => {
    const { setConfig } = useSettingStore.getState();

    setConfig('auto_connect', false);
    setConfig('guessing_poke', false);
    mockSetStorage.mockImplementation((key: string) => {
      if (key === 'guessing_poke') throw new Error('disk full');
    });

    expect(useSettingStore.getState().updateToStorage()).toEqual({ failedKeys: ['guessing_poke'] });
    expect(useSettingStore.getState().configChanges).toEqual({ guessing_poke: false });

    mockSetStorage.mockReset();
    expect(useSettingStore.getState().updateToStorage()).toEqual({ failedKeys: [] });
    expect(mockSetStorage).toHaveBeenCalledTimes(1);
    expect(mockSetStorage).toHaveBeenCalledWith('guessing_poke', false);
  });

  test('failed preferences stay staged', () => {
    useSettingStore.getState().setPreference('default-borderless', true);
    mockUpdate.mockImplementationOnce(() => {
      throw new Error('fail');
    });

    expect(useSettingStore.getState().updateToStorage()).toEqual({ failedKeys: ['default-borderless'] });
    expect(useSettingStore.getState().beamboxPreferenceChanges).toEqual({ 'default-borderless': true });
  });
});

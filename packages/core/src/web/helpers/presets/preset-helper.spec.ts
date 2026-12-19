import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args) => mockPopUp(...args),
  popUpError: (...args) => mockPopUpError(...args),
}));

const mockGetFileFromDialog = jest.fn();
const mockWriteFileDialog = jest.fn();

jest.mock('@core/implementations/dialog', () => ({
  getFileFromDialog: (...args) => mockGetFileFromDialog(...args),
  writeFileDialog: (...args) => mockWriteFileDialog(...args),
}));

jest.mock('@core/helpers/i18n', () => ({
  lang: {
    beambox: {
      right_panel: {
        laser_panel: {
          dropdown: {
            materials: { pre1: 'pre1_name', pre2: 'pre2_name' },
            presets: {},
          },
          preset_management: {
            export_preset_title: 'export_preset_title',
            sure_to_import_presets: 'sure_to_import_presets',
          },
        },
      },
    },
    initialize: { connect_machine_ip: { invalid_format: 'Invalid format' } },
    topmenu: {
      file: {
        all_files: 'all_files',
      },
    },
  },
}));

jest.mock('@core/app/constants/presetNames', () => ({
  inchLabels: {},
  presetNames: { pre1: { material: 'pre1' }, pre2: { material: 'pre2' } },
}));

const mockGetStorage = jest.fn();
const mockSetStorage = jest.fn();
const mockRemoveFromStorage = jest.fn();
const mockSubscribe = jest.fn();

jest.mock('@core/app/stores/storageStore', () => ({
  getStorage: (...args) => mockGetStorage(...args),
  removeFromStorage: (...args) => mockRemoveFromStorage(...args),
  setStorage: (...args) => mockSetStorage(...args),
  useStorageStore: {
    subscribe: (...args) => mockSubscribe(...args),
  },
}));

const mockIsInnerEngravingActive = jest.fn();
const mockGetPromarkInfo = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));
jest.mock('@core/helpers/device/promark/promark-info', () => ({
  getPromarkInfo: () => mockGetPromarkInfo(),
}));

import presetHelper, { exportPresets, getPresetModel, importPresets } from './preset-helper';

let mockStorage = {};

describe('test preset-helper', () => {
  beforeEach(() => {
    presetHelper.resetPresetList();
    jest.resetAllMocks();
    mockStorage = {};
    mockGetStorage.mockImplementation((key) => mockStorage[key]);
    mockSetStorage.mockImplementation((key, value) => {
      mockStorage[key] = JSON.parse(JSON.stringify(value));
    });
    mockRemoveFromStorage.mockImplementation((key) => {
      delete mockStorage[key];
    });
  });

  test('getAllPresets', () => {
    // check __mocks__/app/constants/preset.ts for mock data
    expect(presetHelper.getAllPresets()).toEqual([
      { hide: false, isDefault: true, key: 'pre1', name: 'pre1_name' },
      { hide: false, isDefault: true, key: 'pre2', name: 'pre2_name' },
    ]);
  });

  test('BeamGo material preset model follows the selected device wattage', () => {
    expect(getPresetModel('fbg1')).toBe('fbg1_10');
    mockStorage = { 'beamgo-watts': { BG1: 20, BG2: 10 }, 'last-beamgo-serial': 'BG1' };
    expect(getPresetModel('fbg1')).toBe('fbg1_20');
    mockStorage['last-beamgo-serial'] = 'BG2';
    expect(getPresetModel('fbg1')).toBe('fbg1_10');
  });

  test('getDefaultPreset', () => {
    expect(presetHelper.getDefaultPreset('pre1', 'fbm1')).toEqual({
      power: 30,
      speed: 30,
    });
    expect(presetHelper.getDefaultPreset('pre2', 'fbm1')).toEqual({
      power: 40,
      speed: 40,
    });
    expect(presetHelper.getDefaultPreset('pre1', 'ado1', LayerModule.LASER_10W_DIODE)).toEqual({
      power: 50,
      speed: 50,
    });
    expect(presetHelper.getDefaultPreset('pre2', 'ado1', LayerModule.LASER_10W_DIODE)).toEqual(null);
  });

  test('getPresetsList', () => {
    expect(presetHelper.getPresetsList('fbm1')).toEqual([
      { hide: false, isDefault: true, key: 'pre1', name: 'pre1_name', power: 30, speed: 30 },
      { hide: false, isDefault: true, key: 'pre2', name: 'pre2_name', power: 40, speed: 40 },
    ]);
    expect(presetHelper.getPresetsList('fbm1', LayerModule.LASER_10W_DIODE)).toEqual([]);
    expect(presetHelper.getPresetsList('ado1', LayerModule.LASER_10W_DIODE)).toEqual([
      { hide: false, isDefault: true, key: 'pre1', name: 'pre1_name', power: 50, speed: 50 },
    ]);
    expect(presetHelper.getPresetsList('ado1', LayerModule.LASER_20W_DIODE)).toEqual([
      { hide: false, isDefault: true, key: 'pre2', name: 'pre2_name', power: 60, speed: 60 },
    ]);
  });

  test('modelHasPreset', () => {
    expect(presetHelper.modelHasPreset('fbm1', 'pre1')).toBeTruthy();
    expect(presetHelper.modelHasPreset('fbm1', 'pre3')).toBeFalsy();
    expect(presetHelper.modelHasPreset('ado1', 'pre1')).toBeTruthy();
    expect(presetHelper.modelHasPreset('ado1', 'pre3')).toBeFalsy();
  });

  test('getPresetModel: Promark by laser source, inner engraving on its own', () => {
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockGetPromarkInfo.mockReturnValue({ laserType: 2, watt: 5 });
    expect(getPresetModel('fpm1')).toBe('fpm1_2_5');

    mockIsInnerEngravingActive.mockReturnValue(true);
    expect(getPresetModel('fpm1')).toBe('fpm1_inner_engraving');
    // never for other machines
    expect(getPresetModel('fbm1')).toBe('fbm1');
  });

  test('exportPresets', async () => {
    mockWriteFileDialog.mockResolvedValue('file_name');

    const mockPresets = [
      { key: 'pre3', name: 'pre3_name', power: 77, speed: 77 },
      { hide: false, isDefault: true, key: 'pre1', name: 'pre1_name' },
      { hide: false, isDefault: true, key: 'pre2', name: 'pre2_name' },
      { key: 'pre4', name: 'pre4_name', power: 88, speed: 88 },
    ];

    await exportPresets(mockPresets);
    expect(mockWriteFileDialog).toHaveBeenCalledTimes(1);

    const getContet = mockWriteFileDialog.mock.calls[0][0];

    expect(getContet()).toEqual(JSON.stringify({ presets: mockPresets }));
  });

  test.each([
    '{',
    '{"materials":[]}',
    '{"presets":[{"name":"bad","power":168}]}',
    '{"presets":[{"key":"a","isDefault":true},{"key":"a","isDefault":true}]}',
  ])('rejects %s without replacing stored presets', async (source) => {
    mockPopUp.mockImplementation(({ onConfirm }) => onConfirm());
    await expect(importPresets(new File([source], 'bad.json'))).resolves.toBe(false);
    expect(mockPopUpError).toHaveBeenCalledWith({ message: 'Invalid format' });
    expect(mockSetStorage).not.toHaveBeenCalled();
  });

  test('importPresets', async () => {
    const mockData = {
      presets: [
        { key: 'pre3', name: 'pre3_name', power: 70, speed: 70 },
        { hide: false, isDefault: true, key: 'pre1', power: 85, speed: 100 },
      ],
    };
    const mockFile = new File([JSON.stringify(mockData)], 'file_name');

    mockGetFileFromDialog.mockResolvedValue(mockFile);
    mockPopUp.mockImplementation(({ onConfirm }) => onConfirm());
    await importPresets();
    expect(mockGetFileFromDialog).toHaveBeenCalledTimes(1);
    expect(mockGetFileFromDialog).toHaveBeenLastCalledWith({
      filters: [{ extensions: ['json', 'JSON'], name: 'JSON' }],
    });
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenLastCalledWith({
      buttonType: 'CONFIRM_CANCEL',
      message: 'sure_to_import_presets',
      onConfirm: expect.any(Function),
    });
    expect(mockSetStorage).toHaveBeenCalledTimes(2);
    expect(mockSetStorage).toHaveBeenNthCalledWith(1, 'presets', [
      { key: 'pre3', name: 'pre3_name', power: 70, speed: 70 },
      { hide: false, isDefault: true, key: 'pre1' },
    ]);
    expect(mockGetStorage('presets')).toEqual([
      { key: 'pre3', name: 'pre3_name', power: 70, speed: 70 },
      { hide: false, isDefault: true, key: 'pre1' },
      { hide: false, isDefault: true, key: 'pre2' },
    ]);
    expect(presetHelper.getAllPresets()).toEqual([
      { key: 'pre3', name: 'pre3_name', power: 70, speed: 70 },
      { hide: false, isDefault: true, key: 'pre1', name: 'pre1_name' },
      { hide: false, isDefault: true, key: 'pre2', name: 'pre2_name' },
    ]);
  });

  test('import from old version config', async () => {
    const mockData = {
      customizedLaserConfigs: [
        { name: 'pre3', power: 77, speed: 77 },
        { isDefault: true, key: 'pre4', power: 88, speed: 88 },
      ],
      defaultLaserConfigsInUse: {
        pre4: false,
      },
    };
    const mockFile = new File([JSON.stringify(mockData)], 'file_name');

    mockGetFileFromDialog.mockResolvedValue(mockFile);
    mockPopUp.mockImplementation(({ onConfirm }) => onConfirm());
    await importPresets();
    expect(mockGetFileFromDialog).toHaveBeenCalledTimes(1);
    expect(mockGetFileFromDialog).toHaveBeenLastCalledWith({
      filters: [{ extensions: ['json', 'JSON'], name: 'JSON' }],
    });
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenLastCalledWith({
      buttonType: 'CONFIRM_CANCEL',
      message: 'sure_to_import_presets',
      onConfirm: expect.any(Function),
    });
    expect(mockSetStorage).toHaveBeenCalledTimes(3);
    expect(mockSetStorage).toHaveBeenNthCalledWith(1, 'customizedLaserConfigs', [
      { name: 'pre3', power: 77, speed: 77 },
      { isDefault: true, key: 'pre4', power: 88, speed: 88 },
    ]);
    expect(mockSetStorage).toHaveBeenNthCalledWith(2, 'defaultLaserConfigsInUse', {
      pre4: false,
    });
    expect(mockRemoveFromStorage).toHaveBeenCalledTimes(1);
    expect(mockRemoveFromStorage).toHaveBeenLastCalledWith('presets');
    expect(mockGetStorage('presets')).toEqual([
      { hide: false, isDefault: true, key: 'pre1' },
      { hide: false, isDefault: true, key: 'pre2' },
      { name: 'pre3', power: 77, speed: 77 },
    ]);
    expect(presetHelper.getAllPresets()).toEqual([
      { hide: false, isDefault: true, key: 'pre1', name: 'pre1_name' },
      { hide: false, isDefault: true, key: 'pre2', name: 'pre2_name' },
      { name: 'pre3', power: 77, speed: 77 },
    ]);
  });

  test('savePreset', () => {
    presetHelper.savePreset({
      key: 'pre3',
      name: 'pre3_name',
      power: 70,
      speed: 70,
    });
    expect(mockSetStorage).toHaveBeenCalledTimes(1);
    expect(mockSetStorage).toHaveBeenLastCalledWith('presets', [
      { hide: false, isDefault: true, key: 'pre1', name: 'pre1_name' },
      { hide: false, isDefault: true, key: 'pre2', name: 'pre2_name' },
      { key: 'pre3', name: 'pre3_name', power: 70, speed: 70 },
    ]);
  });

  test('savePresetList', () => {
    const mockPresets = [
      { key: 'pre3', name: 'pre3_name', power: 77, speed: 77 },
      { hide: false, isDefault: true, key: 'pre1', name: 'pre1_name' },
      { hide: false, isDefault: true, key: 'pre2', name: 'pre2_name' },
      { hide: true, key: 'pre4', name: 'pre4_name', power: 88, speed: 88 },
    ];

    presetHelper.savePresetList(mockPresets);
    expect(mockSetStorage).toHaveBeenCalledTimes(1);
    expect(mockSetStorage).toHaveBeenLastCalledWith('presets', mockPresets);
    expect(presetHelper.getAllPresets()).toEqual(mockPresets);
  });

  test('resetPresetList', () => {
    presetHelper.savePreset({
      key: 'pre3',
      name: 'pre3_name',
      power: 70,
      speed: 70,
    });
    expect(mockSetStorage).toHaveBeenCalledTimes(1);
    presetHelper.resetPresetList();
    expect(mockSetStorage).toHaveBeenCalledTimes(2);
    expect(mockSetStorage).toHaveBeenLastCalledWith('presets', [
      { hide: false, isDefault: true, key: 'pre1' },
      { hide: false, isDefault: true, key: 'pre2' },
    ]);
    expect(presetHelper.getAllPresets()).toEqual([
      { hide: false, isDefault: true, key: 'pre1', name: 'pre1_name' },
      { hide: false, isDefault: true, key: 'pre2', name: 'pre2_name' },
    ]);
  });

  test('migrate from old version config', () => {
    mockStorage = {
      customizedLaserConfigs: [
        { name: 'pre3', power: 77, speed: 77 },
        { isDefault: true, key: 'pre4', power: 88, speed: 88 },
      ],
      defaultLaserConfigsInUse: {
        pre4: false,
      },
    };
    presetHelper.reloadPresets(true);
    expect(mockSetStorage).toHaveBeenCalledTimes(1);
    expect(mockGetStorage('presets')).toEqual([
      { hide: false, isDefault: true, key: 'pre1' },
      { hide: false, isDefault: true, key: 'pre2' },
      { name: 'pre3', power: 77, speed: 77 },
    ]);
    expect(presetHelper.getAllPresets()).toEqual([
      { hide: false, isDefault: true, key: 'pre1', name: 'pre1_name' },
      { hide: false, isDefault: true, key: 'pre2', name: 'pre2_name' },
      { name: 'pre3', power: 77, speed: 77 },
    ]);
  });
});

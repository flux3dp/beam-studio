jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/helpers/color/updateLayerColor', () => jest.fn());
jest.mock('@core/helpers/color/updateLayerColorFilter', () => jest.fn());
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('../convertToSymbol', () => ({ getUniqueSymbolName: jest.fn() }));
jest.mock('../redefine', () => ({ redefineSymbol: jest.fn() }));

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

import { askLayerConflict, askNameConflict } from './addToDocument';

describe('symbol insert prompts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useGlobalPreferenceStore.setState({ 'symbol-layer-conflict': 'ask', 'symbol-name-conflict': 'ask' });
  });

  test('ask when the preference is ask', async () => {
    mockPopUp.mockImplementationOnce(({ callbacks }) => callbacks[1]());
    await expect(askNameConflict('Badge')).resolves.toBe('keep');
    mockPopUp.mockImplementationOnce(({ callbacks }) => callbacks[1]());
    await expect(askLayerConflict('Cut')).resolves.toBe('symbol');
    expect(mockPopUp).toHaveBeenCalledTimes(2);
  });

  test('take a fixed preference without asking', async () => {
    useGlobalPreferenceStore.setState({ 'symbol-layer-conflict': 'canvas', 'symbol-name-conflict': 'replace' });

    await expect(askNameConflict('Badge')).resolves.toBe('replace');
    await expect(askLayerConflict('Cut')).resolves.toBe('canvas');
    expect(mockPopUp).not.toHaveBeenCalled();
  });
});

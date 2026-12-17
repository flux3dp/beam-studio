import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { useDocumentStore } from '@core/app/stores/documentStore';

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/actions/canvas/prespray-area', () => ({ togglePresprayArea: jest.fn() }));
jest.mock('@core/app/actions/dialog-caller', () => ({ popDialogById: jest.fn() }));

const mockShowMaterialTestGenerator = jest.fn();

jest.mock(
  '@core/app/components/Generators/showMaterialTestGenerator',
  () =>
    (...args: any[]) =>
      mockShowMaterialTestGenerator(...args),
);
jest.mock('@core/app/components/tutorials/tutorialController', () => ({ getNextStepRequirement: jest.fn() }));

const mockState: Record<string, { hasMultiValue?: boolean; value: any }> = {};
const mockChange = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: () => ({ change: mockChange, getState: () => mockState }),
}));

const mockGetSelectedLayers = jest.fn();

jest.mock('@core/app/stores/layer/layerStore', () => ({
  useLayerStore: (selector: (state: any) => any) => selector({ hasStlPhoto: false, selectedLayers: ['Layer 1'] }),
}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () => [],
  getCurrentLayerName: () => 'Layer 1',
  getLayerElementByName: (name: string) => name,
  getSelectedLayers: () => mockGetSelectedLayers(),
  setSelectedLayers: jest.fn(),
}));

const mockBatchCommand = jest.fn();

jest.mock('@core/app/svgedit/history/history', () => ({ BatchCommand: mockBatchCommand }));

const mockApplyPreset = jest.fn();
const mockResolvePresetConfig = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  applyPreset: (...args: any[]) => mockApplyPreset(...args),
  CUSTOM_PRESET_CONSTANT: ' ',
  getData: jest.fn(),
  objectConfig: [],
  postPresetChange: jest.fn(),
  resolvePresetConfig: (...args: any[]) => mockResolvePresetConfig(...args),
  writeDataLayer: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({ moveToOtherLayer: jest.fn() }));
jest.mock('@core/helpers/layer/check-cut-layer-fill', () => ({
  doesLayerContainFill: () => false,
  isCutPreset: () => false,
  showCutLayerFillAlert: jest.fn(),
}));

const mockPresetList = [
  { isDefault: true, key: 'wood_engraving', name: 'Wood - Engraving', power: 20, speed: 150 },
  {
    isDefault: true,
    key: 'stainless_steel_bw_engraving_diode',
    name: 'Stainless Steel with Spray - Engraving (Diode Laser)',
    power: 100,
  },
];

jest.mock('@core/helpers/presets/preset-helper', () => ({ usePresetList: () => mockPresetList }));
jest.mock('@core/helpers/hooks/useSupportedModules', () => ({ useSupportedModules: () => [1] }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ useInnerEngravingActive: () => false }));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: any) => callback({ Canvas: { addCommandToHistory: mockAddCommandToHistory } }),
}));

const mockUseMaterialBrowser = jest.fn();
const mockInitMaterialBrowser = jest.fn();

jest.mock('@core/helpers/materials/isMaterialBrowserActive', () => ({
  useIsMaterialBrowserActive: () => mockUseMaterialBrowser(),
}));
jest.mock('@core/helpers/materials/material-apply', () => ({
  initMaterialBrowser: () => mockInitMaterialBrowser(),
  switchPresetDpiGroup: jest.fn(),
}));
jest.mock('./MaterialChip', () => () => <button type="button">Material Browser</button>);
jest.mock('./initState', () => jest.fn());
jest.mock('./sideEffects', () => ({
  applyDpiOverrides: jest.fn(),
  applyFullColor: jest.fn(),
  clearMinPower: jest.fn(),
}));
jest.mock('./usePromarkLimit', () => ({ useIsPromarkUV: () => false }));
jest.mock('./getInnerEngravingBlocks', () => () => ({}));

const mockBlock = () => null;

jest.mock('./AdvancedBlock', () => mockBlock);
jest.mock('./AdvancedSettingButton', () => mockBlock);
jest.mock('./AirAssistBlock', () => mockBlock);
jest.mock('./DevBlock', () => mockBlock);
jest.mock('./DottingTimeBlock', () => mockBlock);
jest.mock('./DpiBlock', () => mockBlock);
jest.mock('./EngravingModeBlock', () => mockBlock);
jest.mock('./FillCapsBlock', () => mockBlock);
jest.mock('./FillIntervalBlock', () => mockBlock);
jest.mock('./FrequencyBlock', () => mockBlock);
jest.mock('./HalftoneBlock', () => mockBlock);
jest.mock('./InkBlock', () => mockBlock);
jest.mock('./ModuleBlock', () => mockBlock);
jest.mock('./MultipassBlock', () => mockBlock);
jest.mock('./NumberBlock', () => mockBlock);
jest.mock('./ParameterTitle', () => ({ __esModule: true, default: () => null, PRESET_TITLE_ID: 'preset-title' }));
jest.mock('./PowerBlock', () => mockBlock);
jest.mock('./PulseWidthBlock', () => mockBlock);
jest.mock('./RepeatBlock', () => mockBlock);
jest.mock('./SolidBlock', () => mockBlock);
jest.mock('./SpeedBlock', () => mockBlock);
jest.mock('./UVConfigs/UVLightConfigs', () => mockBlock);
jest.mock('./UVConfigs/UVPrintingConfigs', () => mockBlock);
jest.mock('../ColorBlock', () => mockBlock);

const mockUseMaterialPickerShown = jest.fn();

jest.mock('../MaterialPicker/useMaterialPickerShown', () => () => mockUseMaterialPickerShown());
jest.mock('../MaterialPicker/MaterialPickerTrigger', () => ({ currentLabel, currentPreset, onStage, type }: any) => (
  <div data-testid="material-picker-trigger">
    {currentLabel} type:{type} preset:{currentPreset?.key ?? currentPreset?.name ?? 'none'}
    {onStage && <button onClick={() => onStage('wood_engraving')}>mock-stage</button>}
  </div>
));

import ConfigPanel from './ConfigPanel';

const setPanelState = (diode: { hasMultiValue?: boolean; value: number }) => {
  Object.assign(mockState, {
    configName: { value: 'wood_engraving' },
    diode,
    dpi: { value: 'medium' },
    ink: { value: 1 },
    module: { value: 1 },
    multipass: { value: 1 },
    power: { value: 20 },
    repeat: { value: 1 },
    speed: { value: 150 },
    zStep: { value: 0 },
  });
};

const openDropdown = () => {
  fireEvent.mouseDown(screen.getByRole('combobox'));
};
const getDiodeOption = () =>
  document.querySelector(
    '.ant-select-item-option[title="Stainless Steel with Spray - Engraving (Diode Laser)"]',
  ) as HTMLElement;

beforeEach(() => {
  mockUseMaterialBrowser.mockReturnValue(false);
  mockUseMaterialPickerShown.mockReturnValue(false);
  mockResolvePresetConfig.mockImplementation(({ power, speed }: any) => ({ power, speed }));
});

describe('ConfigPanel preset dropdown: the diode preset', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDocumentStore.setState({ 'enable-diode': false, workarea: 'fbm1' });
    setPanelState({ value: 0 });
  });

  test('is disabled with the Document Settings reason while Diode Laser is off there', () => {
    render(<ConfigPanel />);
    openDropdown();

    const option = getDiodeOption();

    expect(option).toHaveClass('ant-select-item-option-disabled');
    expect(option).toHaveTextContent('Enable Diode Laser in Document Settings to use this preset.');
  });

  test('is disabled with the layer reason while a selected layer has diode off', () => {
    act(() => useDocumentStore.setState({ 'enable-diode': true }));
    setPanelState({ hasMultiValue: true, value: 1 });
    render(<ConfigPanel />);
    openDropdown();

    const option = getDiodeOption();

    expect(option).toHaveClass('ant-select-item-option-disabled');
    expect(option).toHaveTextContent('Turn on Diode Laser for each selected layer to use this preset.');
    fireEvent.click(option);
    expect(mockChange).not.toHaveBeenCalled();
    expect(mockApplyPreset).not.toHaveBeenCalled();
  });

  test('is enabled and applies when diode is on in the document and on every selected layer', () => {
    act(() => useDocumentStore.setState({ 'enable-diode': true }));
    setPanelState({ value: 1 });
    render(<ConfigPanel />);
    openDropdown();

    const option = getDiodeOption();

    expect(option).not.toHaveClass('ant-select-item-option-disabled');
    expect(option).toHaveTextContent('Stainless Steel with Spray - Engraving (Diode Laser)');
    expect(option).not.toHaveTextContent('Diode Laser for each');
    fireEvent.click(option);
    expect(mockChange).toHaveBeenCalledWith(
      expect.objectContaining({ configName: 'stainless_steel_bw_engraving_diode', power: 100 }),
    );
    expect(mockApplyPreset).toHaveBeenCalledTimes(1);
  });

  test('a picker opened while it was available writes nothing once a layer turned diode off', () => {
    act(() => useDocumentStore.setState({ 'enable-diode': true }));
    setPanelState({ value: 1 });
    render(<ConfigPanel />);
    openDropdown();
    // the open list is stale: the panel state changed without a re-render
    mockState.diode = { value: 0 };
    fireEvent.click(getDiodeOption());
    expect(mockChange).not.toHaveBeenCalled();
    expect(mockApplyPreset).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });
});

describe('ConfigPanel: Material Test Generator link', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDocumentStore.setState({ workarea: 'fbm1' });
    setPanelState({ value: 0 });
  });

  test('sits under the preset dropdown for laser layers and opens the generator', () => {
    render(<ConfigPanel />);

    const link = screen.getByRole('button', { name: 'Material Test Generator' });

    expect(document.querySelector('.preset-dropdown-container')!.nextElementSibling).toBe(link);
    expect(screen.queryByRole('button', { name: 'Resize slots & tabs' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Check cutouts' })).toBeNull();
    // a native tool button with a decorative icon before the label, not an antd link button
    expect(link).toHaveAttribute('type', 'button');
    expect(link).toHaveClass('generator-link');
    expect(link).not.toHaveClass('ant-btn');
    expect(link.firstElementChild).toHaveAttribute('aria-hidden');
    expect(link.firstElementChild).toHaveClass('generator-icon');
    expect(link.querySelector('img')).toHaveAttribute('src', 'core-img/generators/material-test.webp');
    fireEvent.click(link);
    expect(mockShowMaterialTestGenerator).toHaveBeenCalledWith(false, expect.any(Function));
    // closing returns focus to the link
    mockShowMaterialTestGenerator.mock.calls[0][1]();
    expect(link).toHaveFocus();
  });

  test('is absent for printing layers', () => {
    mockState.module = { value: 5 };
    render(<ConfigPanel />);

    expect(screen.queryByRole('button', { name: 'Material Test Generator' })).toBeNull();
  });

  test('is absent in the modal and on mobile', () => {
    const { rerender } = render(<ConfigPanel UIType="modal" />);

    expect(screen.queryByRole('button', { name: 'Material Test Generator' })).toBeNull();
    rerender(<ConfigPanel UIType="panel-item" />);
    expect(screen.queryByRole('button', { name: 'Material Test Generator' })).toBeNull();
  });
});

describe('ConfigPanel preset dropdown: search and groups', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDocumentStore.setState({ 'enable-diode': true, workarea: 'fbm1' });
    setPanelState({ value: 1 });
  });

  test('groups the presets under their material and filters them by the search text', () => {
    render(<ConfigPanel />);
    openDropdown();

    const groups = Array.from(document.querySelectorAll('.ant-select-item-group')).map((el) => el.textContent);

    expect(groups).toEqual(['Wood', 'Stainless Steel with Spray']);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'engraving wood' } });

    const options = Array.from(document.querySelectorAll('.ant-select-item-option')).map((el) =>
      el.getAttribute('title'),
    );

    expect(options).toEqual(['Wood - Engraving']);
  });

  test('applies a preset chosen from the list with the shared resolution', () => {
    mockState.configName = { value: ' ' };
    render(<ConfigPanel />);
    openDropdown();
    fireEvent.click(document.querySelector('.ant-select-item-option[title="Wood - Engraving"]') as HTMLElement);
    expect(mockResolvePresetConfig).toHaveBeenCalledWith(mockPresetList[0], { dpi: 'medium', module: 1 });
    expect(mockChange).toHaveBeenCalledWith({ configName: 'wood_engraving', power: 20, speed: 150 });
    expect(mockApplyPreset).toHaveBeenCalledWith('Layer 1', mockPresetList[0], expect.anything());
  });
});

describe('ConfigPanel: material picker in the preset slot', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDocumentStore.setState({ 'enable-diode': false, workarea: 'fbm1' });
    setPanelState({ value: 0 });
    mockUseMaterialPickerShown.mockReturnValue(true);
  });

  test('uses the browser ahead of the guided picker only while the browser is active', () => {
    mockUseMaterialBrowser.mockReturnValue(true);

    const { rerender } = render(<ConfigPanel />);

    expect(mockInitMaterialBrowser).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Material Browser' })).toBeVisible();
    expect(screen.queryByTestId('material-picker-trigger')).toBeNull();

    mockUseMaterialBrowser.mockReturnValue(false);
    rerender(<ConfigPanel UIType="default" />);
    expect(screen.getByTestId('material-picker-trigger')).toBeVisible();
  });

  test('replaces the preset list on the default panel and keeps the generator link under it', () => {
    render(<ConfigPanel />);

    const trigger = screen.getByTestId('material-picker-trigger');

    expect(trigger).toHaveTextContent('Wood - Engraving type:default preset:wood_engraving');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(trigger.parentElement).toHaveClass('preset-dropdown-container');
    expect(trigger.parentElement!.nextElementSibling).toBe(
      screen.getByRole('button', { name: 'Material Test Generator' }),
    );
  });

  test('shows the actual label of a saved preset named parameters', () => {
    mockState.configName = { value: 'parameters' };
    mockPresetList.push({ isDefault: false, key: 'parameters', name: 'parameters', power: 37 });
    render(<ConfigPanel />);
    mockPresetList.pop();
    expect(screen.getByTestId('material-picker-trigger')).toHaveTextContent(
      'parameters type:default preset:parameters',
    );
  });

  test('shows Custom for a layer edited by hand', () => {
    mockState.configName = { value: ' ' };
    render(<ConfigPanel />);
    expect(screen.getByTestId('material-picker-trigger')).toHaveTextContent('Custom type:default preset:none');
  });

  test('replaces the mobile preset item', () => {
    render(<ConfigPanel UIType="panel-item" />);
    expect(screen.getByTestId('material-picker-trigger')).toHaveTextContent('type:panel-item');
  });

  test('stages the choice in the object modal without writing to the layer', () => {
    render(<ConfigPanel UIType="modal" />);
    fireEvent.click(screen.getByRole('button', { name: 'mock-stage' }));
    expect(mockChange).toHaveBeenCalledWith({ configName: 'wood_engraving', power: 20, speed: 150 });
    expect(mockApplyPreset).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  test('keeps the preset list when the picker is not offered (tutorial, printing, Promark)', () => {
    mockUseMaterialBrowser.mockReturnValue(false);
    mockUseMaterialPickerShown.mockReturnValue(false);
    render(<ConfigPanel />);
    expect(screen.queryByTestId('material-picker-trigger')).toBeNull();
    expect(screen.getByRole('combobox')).toBeInTheDocument();
  });
});

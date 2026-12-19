import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { setStorage } from '@mocks/@core/app/stores/storageStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';

const mockIsDev = jest.fn();

jest.mock(
  '@core/helpers/is-dev',
  () =>
    (...args) =>
      mockIsDev(...args),
);

jest.mock('./ConfigSlider', () => ({ id, max, min, onChange, value }: any) => (
  <input
    className="mock-config-slider"
    id={id}
    max={max}
    min={min}
    onChange={(e) => onChange(Number(e.target.value))}
    step={0.1}
    type="range"
    value={value}
  />
));

jest.mock(
  './ConfigValueDisplay',
  () =>
    ({
      ariaDescribedBy,
      ariaLabel,
      decimal = 0,
      hasMultiValue = false,
      inputId,
      max,
      min,
      onChange,
      onOutOfRange,
      options,
      outOfRange,
      type = 'default',
      unit,
      value,
    }: any) => (
      <div aria-describedby={ariaDescribedBy} data-testid="mock-value-display">
        MockConfigValueDisplay
        <p>outOfRange: {outOfRange}</p>
        <button onClick={() => onOutOfRange?.({ kind: 'max', limit: max, raw: '999' })} type="button">
          MockTypeAboveMax
        </button>
        <button onClick={() => onOutOfRange?.({ kind: 'invalid', raw: 'abc' })} type="button">
          MockTypeText
        </button>
        <p>ariaLabel: {ariaLabel}</p>
        <p>inputId: {inputId}</p>
        <p>type: {type}</p>
        <p>max: {max}</p>
        <p>min: {min}</p>
        <p>value: {value}</p>
        <p>unit: {unit}</p>
        <p>hasMultiValue: {hasMultiValue}</p>
        <p>decimal: {decimal}</p>
        <p>options: {JSON.stringify(options)}</p>
        <button onClick={() => onChange(88)} type="button">
          MockConfigValueDisplayButton
        </button>
      </div>
    ),
);

jest.mock('../ObjectPanelItem', () => ({
  Item: ({ content, id, label, onClick }: any) => (
    <div onClick={onClick}>
      MockObjectPanelItem
      <div>id: {id}</div>
      <div>content: {content}</div>
      <div>label: {label}</div>
    </div>
  ),
}));

const mockWriteData = jest.fn();

// layers are stood in for by their names; each has its own speed and may contain vector paths
const mockLayerSpeeds: Record<string, number> = {};
const mockVectorLayers = new Set<string>();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  CUSTOM_PRESET_CONSTANT: 'CUSTOM_PRESET_CONSTANT',
  getData: (layer: string, key: string) => (key === 'speed' ? mockLayerSpeeds[layer] : undefined),
  writeData: (...args) => mockWriteData(...args),
}));

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (name: string) => name,
}));

const mockShowVectorSpeedConstraintSetting = jest.fn();

jest.mock('@core/app/components/settings/modal/SettingsModal', () => ({
  showVectorSpeedConstraintSetting: (...args) => mockShowVectorSpeedConstraintSetting(...args),
}));

const mockUseGlobalPreferenceStore = jest.fn();
const initialGlobalPreference = {
  'print-advanced-mode': false,
  vector_speed_constraint: true,
};
const mockGlobalPreference = { ...initialGlobalPreference };

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: (...args) => mockUseGlobalPreferenceStore(...args),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: mockAddCommandToHistory,
}));

let batchCmd = { count: 0, onAfter: undefined };
const mockBatchCommand = jest.fn().mockImplementation(() => {
  batchCmd = { count: batchCmd.count + 1, onAfter: undefined };

  return batchCmd;
});

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: mockBatchCommand,
}));

const mockCreateEventEmitter = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: (...args) => mockCreateEventEmitter(...args),
}));

const mockEmit = jest.fn();

const mockUpdateActiveKey = jest.fn();

jest.mock('../contexts/ObjectPanelContext', () => ({
  ObjectPanelContext: React.createContext({
    activeKey: null,
    updateActiveKey: (...args) => mockUpdateActiveKey(...args),
  }),
}));

jest.mock('@core/helpers/layer/check-vector', () => (layers: string[]) => layers.some((l) => mockVectorLayers.has(l)));

const mockInitState = jest.fn();

jest.mock('./initState', () => mockInitState);

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';

import SpeedBlock from './SpeedBlock';

const mockCurveEngravingState = { hasData: false, maxAngle: 0 };

jest.mock('@core/app/stores/curveEngravingStore', () => ({
  useCurveEngravingStore: (selector?: (state: { hasData: boolean; maxAngle: number }) => unknown) =>
    selector ? selector(mockCurveEngravingState) : mockCurveEngravingState,
}));

const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

const mockGetAutoFeeder = jest.fn();

jest.mock('@core/helpers/addOn', () => ({
  getAutoFeeder: (...args) => mockGetAutoFeeder(...args),
}));

const mockUseConfigPanelStore = jest.fn();
const mockChange = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (...args) => mockUseConfigPanelStore(...args),
}));

describe('test SpeedBlock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useLayerStore.setState({ hasVector: false, selectedLayers: ['layer1', 'layer2'] });
    Object.assign(mockLayerSpeeds, { layer1: 87, layer2: 87 });
    mockVectorLayers.clear();
    mockVectorLayers.add('layer1').add('layer2');
    mockCreateEventEmitter.mockReturnValueOnce({
      emit: mockEmit,
    });
    mockCurveEngravingState.hasData = false;
    setStorage('default-units', 'mm');
    mockUseWorkarea.mockReturnValue('fbm1');
    mockGetAutoFeeder.mockReturnValue(false);
    mockUseConfigPanelStore.mockReturnValue({
      change: mockChange,
      module: { hasMultiValue: false, value: LayerModule.LASER_10W_DIODE },
      speed: { hasMultiValue: false, value: 87 },
    });
    Object.assign(mockGlobalPreference, initialGlobalPreference);
    mockUseGlobalPreferenceStore.mockImplementation((selector) => {
      return selector(mockGlobalPreference);
    });
    mockIsDev.mockReturnValue(true);
  });

  it('should render correctly when unit is mm', () => {
    const { container, getByText } = render(<SpeedBlock />);

    expect(container).toMatchSnapshot();
    expect(getByText('ariaLabel: Speed')).toBeInTheDocument();
  });

  it('should render correctly when unit is inches', () => {
    setStorage('default-units', 'inches');

    const { container } = render(<SpeedBlock />);

    expect(container).toMatchSnapshot();
  });

  it('should render correctly when type is panel-item', () => {
    const { container } = render(<SpeedBlock type="panel-item" />);

    expect(container).toMatchSnapshot();
  });

  it('should render correctly when has vector warning', () => {
    useLayerStore.setState({ hasVector: true });

    const { container } = render(<SpeedBlock />);

    expect(container).toMatchSnapshot();
    expect(container.querySelector('.warning')).toBeInTheDocument();
  });

  it('should render correctly when has curve engraving data', () => {
    mockUseWorkarea.mockReturnValue('fbb2');
    mockCurveEngravingState.hasData = true;

    const { container } = render(<SpeedBlock />);

    // Curve engraving limits maxValue but doesn't show a warning
    expect(container).toMatchSnapshot();
  });

  it('should render correctly when has auto feeder vector speed warning', () => {
    mockUseWorkarea.mockReturnValue('fbb2');
    mockGetAutoFeeder.mockReturnValue(true);
    mockGlobalPreference['print-advanced-mode'] = true;
    useLayerStore.setState({ hasVector: true });

    const { container } = render(<SpeedBlock />);

    expect(container).toMatchSnapshot();
    expect(container.querySelector('.warning')).toBeInTheDocument();
  });

  it('should render correctly when has low speed warning', () => {
    mockUseWorkarea.mockReturnValue('fhexa1');
    useLayerStore.setState({ hasVector: true });
    Object.assign(mockLayerSpeeds, { layer1: 1, layer2: 1 });

    mockUseConfigPanelStore.mockReturnValue({
      change: mockChange,
      module: { hasMultiValue: false, value: LayerModule.LASER_10W_DIODE },
      speed: { value: 1 },
    });

    const { container } = render(<SpeedBlock />);

    expect(container).toMatchSnapshot();
    expect(container.querySelector('.warning')).toBeInTheDocument();
  });

  it('should render correctly when module is 4C', () => {
    mockIsDev.mockReturnValue(false);
    mockUseWorkarea.mockReturnValue('fbm2');

    mockUseConfigPanelStore.mockReturnValue({
      change: mockChange,
      module: { hasMultiValue: false, value: LayerModule.PRINTER_4C },
      speed: { value: 1 },
    });

    const { container } = render(<SpeedBlock />);

    expect(container).toMatchSnapshot();
  });

  test('onChange should work', () => {
    const { container } = render(<SpeedBlock />);

    expect(mockCreateEventEmitter).toHaveBeenCalledTimes(1);
    expect(mockCreateEventEmitter).toHaveBeenLastCalledWith('time-estimation-button');

    expect(mockChange).not.toHaveBeenCalled();
    expect(mockWriteData).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
    expect(mockBatchCommand).not.toHaveBeenCalled();
    expect(batchCmd.count).toBe(0);

    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: '88' } });
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange).toHaveBeenLastCalledWith({ configName: 'CUSTOM_PRESET_CONSTANT', speed: 88 });
    expect(mockBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockBatchCommand).toHaveBeenLastCalledWith('Change speed');
    expect(batchCmd.count).toBe(1);
    expect(mockWriteData).toHaveBeenCalledTimes(4);
    expect(mockWriteData).toHaveBeenNthCalledWith(1, 'layer1', 'speed', 88, {
      applyPrinting: true,
      batchCmd,
    });
    expect(mockWriteData).toHaveBeenNthCalledWith(2, 'layer1', 'configName', 'CUSTOM_PRESET_CONSTANT', { batchCmd });
    expect(mockWriteData).toHaveBeenNthCalledWith(3, 'layer2', 'speed', 88, {
      applyPrinting: true,
      batchCmd,
    });
    expect(mockWriteData).toHaveBeenNthCalledWith(4, 'layer2', 'configName', 'CUSTOM_PRESET_CONSTANT', { batchCmd });
    expect(mockEmit).toHaveBeenCalledTimes(1);
    expect(mockEmit).toHaveBeenLastCalledWith('SET_ESTIMATED_TIME', null);
    expect(batchCmd.onAfter).toBe(mockInitState);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenLastCalledWith(batchCmd);
  });

  test('onChange of value display should work correctly', () => {
    const { getByText } = render(<SpeedBlock type="modal" />);

    expect(mockCreateEventEmitter).toHaveBeenCalledTimes(1);
    expect(mockCreateEventEmitter).toHaveBeenLastCalledWith('time-estimation-button');
    expect(getByText('type: modal')).toBeInTheDocument();

    expect(mockChange).not.toHaveBeenCalled();
    expect(mockWriteData).not.toHaveBeenCalled();
    expect(mockEmit).not.toHaveBeenCalled();
    fireEvent.click(getByText('MockConfigValueDisplayButton'));
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange).toHaveBeenLastCalledWith({ configName: 'CUSTOM_PRESET_CONSTANT', speed: 88 });
    expect(mockWriteData).not.toHaveBeenCalled();
    expect(mockBatchCommand).not.toHaveBeenCalled();
  });

  test('a typed speed outside the range is refused and explained in the shown unit', () => {
    setStorage('default-units', 'inches');

    const { getByText } = render(<SpeedBlock />);

    expect(getByText('outOfRange: reject')).toBeInTheDocument();
    fireEvent.click(getByText('MockTypeAboveMax'));
    expect(getByText('Speed unchanged. Enter a value within 0.02–11.81 in/s.')).toBeInTheDocument();
    expect(mockChange).not.toHaveBeenCalled();
    expect(mockWriteData).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();
  });

  describe('vector cutting speed cap', () => {
    const setSpeedState = (value: number, hasMultiValue = false) =>
      mockUseConfigPanelStore.mockReturnValue({
        change: mockChange,
        module: { hasMultiValue: false, value: LayerModule.LASER_10W_DIODE },
        speed: { hasMultiValue, value },
      });

    test('shows hundredths from typed speeds without changing the slider increment', () => {
      setSpeedState(0.54);
      render(<SpeedBlock />);
      expect(screen.getByText('decimal: 4')).toBeInTheDocument();
      expect(screen.getByText('value: 0.54')).toBeInTheDocument();
    });

    beforeEach(() => {
      mockUseWorkarea.mockReturnValue('fbb1b');
      useLayerStore.setState({ hasVector: true, selectedLayers: ['layer1'] });
    });

    test('says the cap and keeps showing the speed the user set', () => {
      Object.assign(mockLayerSpeeds, { layer1: 100 });
      setSpeedState(100);

      const { getByRole, getByText } = render(<SpeedBlock />);
      const warning = getByText(
        'Vector cutting speed is capped at 20 mm/s. Fills and images use the layer’s speed setting.',
      );

      expect(getByText('value: 100')).toBeInTheDocument();
      expect(getByRole('button', { name: 'Open Preferences' })).toBeInTheDocument();
      // the speed field is described by the warning
      expect(getByText('MockConfigValueDisplay').closest('[aria-describedby]')).toHaveAttribute(
        'aria-describedby',
        warning.id,
      );
    });

    test('uses the auto feeder wording when the auto feeder is on', () => {
      mockUseWorkarea.mockReturnValue('fbb2');
      mockGetAutoFeeder.mockReturnValue(true);
      Object.assign(mockLayerSpeeds, { layer1: 100 });
      setSpeedState(100);

      const { getByText } = render(<SpeedBlock />);

      expect(getByText(/^With Auto Feeder, vector cutting speed is capped at/)).toBeInTheDocument();
    });

    test('says the cap in in/s when the document is in inches', () => {
      setStorage('default-units', 'inches');
      Object.assign(mockLayerSpeeds, { layer1: 100 });
      setSpeedState(100);

      const { getByText } = render(<SpeedBlock />);

      expect(getByText(/^Vector cutting speed is capped at 0\.79 in\/s\./)).toBeInTheDocument();
    });

    test('a fast raster-only layer selected with a slow vector layer is not capped', () => {
      useLayerStore.setState({ hasVector: true, selectedLayers: ['raster', 'vector'] });
      Object.assign(mockLayerSpeeds, { raster: 100, vector: 10 });
      mockVectorLayers.clear();
      mockVectorLayers.add('vector');
      setSpeedState(100, true);

      const { container, queryByRole } = render(<SpeedBlock />);

      expect(container).not.toHaveTextContent('capped');
      expect(queryByRole('button', { name: 'Open Preferences' })).toBeNull();
    });

    test('a non-current layer below the minimum warning speed triggers the low speed warning', () => {
      mockUseWorkarea.mockReturnValue('fbm1');
      useLayerStore.setState({ hasVector: false, selectedLayers: ['slow', 'normal'] });
      Object.assign(mockLayerSpeeds, { normal: 20, slow: 1 });
      setSpeedState(20, true);

      const { getByText } = render(<SpeedBlock />);

      expect(getByText(/Low speed might cause burning/)).toBeInTheDocument();
    });

    test('mixed speeds warn when one vector layer is above the cap', () => {
      useLayerStore.setState({ hasVector: true, selectedLayers: ['slow', 'fast'] });
      Object.assign(mockLayerSpeeds, { fast: 100, slow: 10 });
      mockVectorLayers.clear();
      mockVectorLayers.add('slow').add('fast');
      setSpeedState(10, true);

      const { container } = render(<SpeedBlock />);

      expect(container).toHaveTextContent('Vector cutting speed is capped at 20 mm/s.');
    });

    test('in the parameter dialog the speed being edited is compared, not the saved one', () => {
      Object.assign(mockLayerSpeeds, { layer1: 10 });
      setSpeedState(100);

      const { container } = render(<SpeedBlock type="modal" />);

      expect(container).toHaveTextContent('Vector cutting speed is capped at 20 mm/s.');
    });

    test('no warning with the limit turned off in Preferences', () => {
      mockGlobalPreference.vector_speed_constraint = false;
      Object.assign(mockLayerSpeeds, { layer1: 100 });
      setSpeedState(100);

      const { container } = render(<SpeedBlock />);

      expect(container).not.toHaveTextContent('capped');
    });

    test('Open Preferences opens the Limit Cutting Speed setting and changes nothing', () => {
      Object.assign(mockLayerSpeeds, { layer1: 100 });
      setSpeedState(100);

      const { getByRole } = render(<SpeedBlock />);
      const button = getByRole('button', { name: 'Open Preferences' });

      fireEvent.click(button);
      expect(mockShowVectorSpeedConstraintSetting).toHaveBeenCalledTimes(1);
      expect(mockUpdateActiveKey).not.toHaveBeenCalled();
      expect(mockChange).not.toHaveBeenCalled();
      expect(mockWriteData).not.toHaveBeenCalled();

      // closing Preferences returns focus to the button
      mockShowVectorSpeedConstraintSetting.mock.calls[0][0]();
      expect(button).toHaveFocus();
    });

    test('in the mobile Speed popover, the popover closes before Preferences opens', () => {
      Object.assign(mockLayerSpeeds, { layer1: 100 });
      setSpeedState(100);

      const { getByRole } = render(
        <ObjectPanelContext value={{ activeKey: 'speed', updateActiveKey: mockUpdateActiveKey } as any}>
          <SpeedBlock type="panel-item" />
        </ObjectPanelContext>,
      );

      fireEvent.click(getByRole('button', { name: 'Open Preferences' }));
      expect(mockUpdateActiveKey).toHaveBeenCalledWith(null);
      expect(mockShowVectorSpeedConstraintSetting).toHaveBeenCalledTimes(1);
      expect(mockUpdateActiveKey.mock.invocationCallOrder[0]).toBeLessThan(
        mockShowVectorSpeedConstraintSetting.mock.invocationCallOrder[0],
      );
    });

    test('the low speed warning has no Open Preferences', () => {
      mockUseWorkarea.mockReturnValue('fhexa1');
      Object.assign(mockLayerSpeeds, { layer1: 1 });
      setSpeedState(1);

      const { container, queryByRole } = render(<SpeedBlock />);

      expect(container.querySelector('.warning')).toBeInTheDocument();
      expect(queryByRole('button', { name: 'Open Preferences' })).toBeNull();
    });
  });

  describe('help', () => {
    const getHelpButtons = () => screen.queryAllByRole('button', { name: 'About Speed' });

    test('laser layers explain the laser speed', () => {
      render(<SpeedBlock />);

      expect(getHelpButtons()).toHaveLength(1);
      expect(getHelpButtons()[0]).toHaveAccessibleDescription(expect.stringContaining('How fast the laser moves'));
    });

    test('printing layers explain the print head speed', () => {
      mockUseConfigPanelStore.mockReturnValue({
        change: mockChange,
        module: { hasMultiValue: false, value: LayerModule.PRINTER },
        speed: { hasMultiValue: false, value: 60 },
      });
      render(<SpeedBlock />);

      expect(getHelpButtons()[0]).toHaveAccessibleDescription('How fast the print head moves across the material.');
    });

    test('Promark keeps its own note as the only help', () => {
      mockUseWorkarea.mockReturnValue('fpm1');
      render(<SpeedBlock />);

      expect(getHelpButtons()).toHaveLength(1);
      expect(getHelpButtons()[0]).toHaveAccessibleDescription(
        'Speed parameters are not applicable to gradient images.',
      );
      expect(document.querySelectorAll('.anticon-question-circle')).toHaveLength(1);
    });
  });
});

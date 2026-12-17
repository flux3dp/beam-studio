import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

import en from '@core/app/lang/en';
import { useLayerStore } from '@core/app/stores/layer/layerStore';

jest.mock('./AdvancedPowerPanel', () => ({ onClose }: any) => (
  <div id="AdvancedPowerPanel">
    MockAdvancedPowerPanel
    <button onClick={onClose} type="button">
      AdvancedPowerPanelClose
    </button>
  </div>
));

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
      <div aria-describedby={ariaDescribedBy} data-multi={String(hasMultiValue)} data-testid="mock-value-display">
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

const mockGetLayerByName = jest.fn();

// pulled in by ./sideEffects, its import chain reaches a worker jest cannot parse
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getLayerByName: (...args) => mockGetLayerByName(...args),
}));

const mockGetData = jest.fn();
const mockGetMultiSelectData = jest.fn();
const mockWriteDataLayer = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  CUSTOM_PRESET_CONSTANT: 'CUSTOM_PRESET_CONSTANT',
  getData: (...args) => mockGetData(...args),
  getMultiSelectData: (...args) => mockGetMultiSelectData(...args),
  writeDataLayer: (...args) => mockWriteDataLayer(...args),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args) => mockAddCommandToHistory(...args),
}));

let batchCmd = { count: 0, onAfter: undefined };
const mockBatchCommand = jest.fn().mockImplementation(() => {
  batchCmd = { count: batchCmd.count + 1, onAfter: undefined };

  return batchCmd;
});

jest.mock('@core/app/svgedit/history/history', () => ({
  BatchCommand: mockBatchCommand,
}));

const mockCheckPwmImages = jest.fn();

jest.mock(
  '@core/helpers/layer/check-pwm-images',
  () =>
    (...args) =>
      mockCheckPwmImages(...args),
);

const mockEventsOn = jest.fn();
const mockEventsOff = jest.fn();

jest.mock('../contexts/ObjectPanelController', () => ({
  events: {
    off: mockEventsOff,
    on: mockEventsOn,
  },
}));

const mockInitState = jest.fn();

jest.mock('./initState', () => mockInitState);

const mockGetCurrentLayerName = jest.fn();
const mockGetLayerElementByName = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getCurrentLayerName: (...args) => mockGetCurrentLayerName(...args),
  getLayerElementByName: (...args) => mockGetLayerElementByName(...args),
}));

const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

const mockUseIsPromarkUV = jest.fn();
const mockUsePromarkLimit = jest.fn();

jest.mock('./usePromarkLimit', () => ({
  __esModule: true,
  default: () => mockUsePromarkLimit(),
  useIsPromarkUV: () => mockUseIsPromarkUV(),
}));

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';

import PowerBlock from './PowerBlock';

const mockUseConfigPanelStore = jest.fn();
const mockChange = jest.fn();
const mockUpdate = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (...args) => mockUseConfigPanelStore(...args),
}));

describe('test PowerBlock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useLayerStore.setState({ selectedLayers: ['layer1', 'layer2'] });
    mockUseConfigPanelStore.mockReturnValue({
      change: mockChange,
      power: { hasMultiValue: false, value: 87 },
      update: mockUpdate,
    });
    mockCheckPwmImages.mockReturnValue(false);
    mockGetLayerByName.mockImplementation((name) => name);
    mockGetData.mockReturnValue(0);
    mockGetCurrentLayerName.mockReturnValue('layer1');
    mockGetLayerElementByName.mockReturnValue(null);
    mockUseWorkarea.mockReturnValue('fbb1b');
    mockUseIsPromarkUV.mockReturnValue(false);
    mockUsePromarkLimit.mockReturnValue({});
    batchCmd = { count: 0, onAfter: undefined };
  });

  it('should render correctly', () => {
    const { container, getByText, unmount } = render(<PowerBlock />);

    expect(container).toMatchSnapshot();
    expect(getByText('ariaLabel: Power')).toBeInTheDocument();
    expect(mockEventsOn).toHaveBeenCalledTimes(1);
    expect(mockEventsOn).toHaveBeenLastCalledWith('pwm-changed', expect.any(Function));
    unmount();
    expect(mockEventsOff).toHaveBeenCalledTimes(1);
    expect(mockEventsOff).toHaveBeenLastCalledWith('pwm-changed', expect.any(Function));
  });

  it('should render correctly when type is panel-item', () => {
    const { container } = render(<PowerBlock type="panel-item" />);

    expect(container).toMatchSnapshot();
  });

  it('should render correctly whe power is low', () => {
    mockUseConfigPanelStore.mockReturnValue({
      change: mockChange,
      power: { value: 7 },
      update: mockUpdate,
    });

    const { container } = render(<PowerBlock />);

    expect(container).toMatchSnapshot();
  });

  it('should render correctly when hasPwmImages is true', () => {
    mockCheckPwmImages.mockReturnValue(true);

    const { getByRole, getByText } = render(<PowerBlock />);

    // a real button, so it is reachable by keyboard and announced by name
    fireEvent.click(getByRole('button', { name: 'Depth Mode Power Settings' }));
    expect(getByText('MockAdvancedPowerPanel')).toBeInTheDocument();
  });

  test('onChange should work', () => {
    const { container } = render(<PowerBlock />);

    expect(mockChange).not.toHaveBeenCalled();
    expect(mockWriteDataLayer).not.toHaveBeenCalled();
    expect(mockBatchCommand).not.toHaveBeenCalled();
    expect(batchCmd.count).toBe(0);

    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: '88' } });
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange).toHaveBeenLastCalledWith({ configName: 'CUSTOM_PRESET_CONSTANT', power: 88 });
    expect(mockBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockBatchCommand).toHaveBeenLastCalledWith('Change power');
    expect(batchCmd.count).toBe(1);
    expect(mockGetLayerByName).toHaveBeenCalledTimes(2);
    expect(mockGetLayerByName).toHaveBeenNthCalledWith(1, 'layer1');
    expect(mockGetLayerByName).toHaveBeenNthCalledWith(2, 'layer2');
    expect(mockWriteDataLayer).toHaveBeenCalledTimes(4);
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(1, 'layer1', 'power', 88, { batchCmd });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(2, 'layer1', 'configName', 'CUSTOM_PRESET_CONSTANT', {
      batchCmd,
    });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(3, 'layer2', 'power', 88, { batchCmd });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(4, 'layer2', 'configName', 'CUSTOM_PRESET_CONSTANT', {
      batchCmd,
    });
    expect(mockGetData).toHaveBeenCalledTimes(2);
    expect(mockGetData).toHaveBeenNthCalledWith(1, 'layer1', 'minPower');
    expect(mockGetData).toHaveBeenNthCalledWith(2, 'layer2', 'minPower');
    expect(batchCmd.onAfter).toBe(mockInitState);
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenLastCalledWith(batchCmd);
  });

  test('change power to less than minPower should work', () => {
    mockGetData.mockReturnValue(88);

    const { container } = render(<PowerBlock />);

    expect(mockChange).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockWriteDataLayer).not.toHaveBeenCalled();
    expect(mockBatchCommand).not.toHaveBeenCalled();
    expect(batchCmd.count).toBe(0);
    mockGetMultiSelectData.mockReturnValue({ value: 0 });

    const input = container.querySelector('input');

    fireEvent.change(input, { target: { value: '86' } });
    expect(mockBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockBatchCommand).toHaveBeenLastCalledWith('Change power');
    expect(batchCmd.count).toBe(1);
    expect(mockGetLayerByName).toHaveBeenCalledTimes(2);
    expect(mockGetLayerByName).toHaveBeenNthCalledWith(1, 'layer1');
    expect(mockGetLayerByName).toHaveBeenNthCalledWith(2, 'layer2');
    expect(mockWriteDataLayer).toHaveBeenCalledTimes(6);
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(1, 'layer1', 'power', 86, { batchCmd });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(2, 'layer1', 'configName', 'CUSTOM_PRESET_CONSTANT', {
      batchCmd,
    });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(3, 'layer1', 'minPower', 0, { batchCmd });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(4, 'layer2', 'power', 86, { batchCmd });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(5, 'layer2', 'configName', 'CUSTOM_PRESET_CONSTANT', {
      batchCmd,
    });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(6, 'layer2', 'minPower', 0, { batchCmd });
    expect(mockGetData).toHaveBeenCalledTimes(2);
    expect(mockGetData).toHaveBeenNthCalledWith(1, 'layer1', 'minPower');
    expect(mockGetData).toHaveBeenNthCalledWith(2, 'layer2', 'minPower');
    expect(mockGetMultiSelectData).toHaveBeenCalledTimes(1);
    expect(mockGetMultiSelectData).toHaveBeenLastCalledWith(['layer1', 'layer2'], 0, 'minPower');
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange).toHaveBeenLastCalledWith({ configName: 'CUSTOM_PRESET_CONSTANT', power: 86 });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenLastCalledWith({ minPower: { value: 0 } });
  });

  describe('Promark UV', () => {
    beforeEach(() => {
      mockUseIsPromarkUV.mockReturnValue(true);
      mockUsePromarkLimit.mockReturnValue({ power: { max: 100, min: 15.5 } });
      mockUseConfigPanelStore.mockReturnValue({
        change: mockChange,
        frequency: { hasMultiValue: false, value: 120 },
        power: { hasMultiValue: false, value: 87 },
        update: mockUpdate,
      });
    });

    test('shows the power its frequency stands for, within the UV range', () => {
      const { getByText } = render(<PowerBlock />);

      // 120kHz measured 1.8W of 4.5W
      expect(getByText('value: 40')).toBeInTheDocument();
      expect(getByText('min: 15.5')).toBeInTheDocument();
      expect(getByText('max: 100')).toBeInTheDocument();
    });

    test('the slider starts at the next whole percent, the input keeps the decimal minimum', () => {
      const { container } = render(<PowerBlock />);

      expect(container.querySelector('#power_value')).toHaveAttribute('min', '16');
    });

    test('writes the linked frequency with the power', () => {
      const { container } = render(<PowerBlock />);

      // 50% lies between 80kHz (62.2%) and 100kHz (48.9%)
      fireEvent.change(container.querySelector('input'), { target: { value: '50' } });
      expect(mockChange).toHaveBeenLastCalledWith({
        configName: 'CUSTOM_PRESET_CONSTANT',
        frequency: expect.closeTo(98.333, 3),
        power: 50,
      });
      expect(mockWriteDataLayer).toHaveBeenCalledWith('layer1', 'power', 50, { batchCmd });
      expect(mockWriteDataLayer).toHaveBeenCalledWith('layer1', 'frequency', expect.closeTo(98.333, 3), { batchCmd });
      expect(mockWriteDataLayer).toHaveBeenCalledWith('layer2', 'frequency', expect.closeTo(98.333, 3), { batchCmd });
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });

    test('100% keeps a layer frequency already in the 30–40kHz band, per layer', () => {
      // the panel shows the current layer's 110kHz (44%); layer1 sits at 35kHz, layer2 at 110kHz
      mockGetData.mockImplementation((layer: string, key: string) =>
        key === 'frequency' ? (layer === 'layer1' ? 35 : 110) : undefined,
      );

      const { container } = render(<PowerBlock />);

      fireEvent.change(container.querySelector('input'), { target: { value: '100' } });
      expect(mockChange).toHaveBeenLastCalledWith({ configName: 'CUSTOM_PRESET_CONSTANT', frequency: 40, power: 100 });
      expect(mockWriteDataLayer).toHaveBeenCalledWith('layer1', 'frequency', 35, { batchCmd });
      expect(mockWriteDataLayer).toHaveBeenCalledWith('layer2', 'frequency', 40, { batchCmd });
    });
  });

  describe('high power note', () => {
    const createLayer = (strength: number, display?: string) => {
      const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      layer.setAttribute('data-strength', String(strength));

      if (display) layer.setAttribute('display', display);

      return layer;
    };

    beforeEach(() => {
      mockGetData.mockImplementation((layer: Element, key: string) =>
        key === 'power' ? Number(layer.getAttribute('data-strength')) : 0,
      );
    });

    test('keeps fractional power visible above the warning threshold', () => {
      mockGetLayerElementByName.mockReturnValue(createLayer(70.01));
      mockUseConfigPanelStore.mockReturnValue({ change: mockChange, power: { hasMultiValue: false, value: 70.01 } });

      const { getByText } = render(<PowerBlock />);

      expect(getByText('decimal: 2')).toBeInTheDocument();
      expect(getByText('Power above 70% wears the laser tube faster.')).toBeInTheDocument();
    });

    test('a high-power layer does not mask a different layer below the firing threshold', () => {
      mockUseWorkarea.mockReturnValue('fbm1');

      const layers = { layer1: createLayer(93), layer2: createLayer(1) };

      mockGetLayerElementByName.mockImplementation((name: string) => layers[name]);
      mockUseConfigPanelStore.mockReturnValue({ change: mockChange, power: { hasMultiValue: true, value: 93 } });

      const { getByText } = render(<PowerBlock />);

      expect(getByText(/Power above 70%/)).toHaveTextContent(/Lower laser power/);
    });

    test('a mixed selection warns about the low power of a non-current layer', () => {
      mockUseWorkarea.mockReturnValue('fbm1');

      const layers = { layer1: createLayer(15), layer2: createLayer(1) };

      mockGetLayerElementByName.mockImplementation((name: string) => layers[name]);
      mockUseConfigPanelStore.mockReturnValue({ change: mockChange, power: { hasMultiValue: true, value: 15 } });

      const { getByText } = render(<PowerBlock />);

      expect(getByText(/Lower laser power/)).toBeInTheDocument();
    });

    test('shows above 70% on a non high power model', () => {
      const layers = { layer1: createLayer(80), layer2: createLayer(5) };

      mockGetLayerElementByName.mockImplementation((name: string) => layers[name]);

      const { container, getByText } = render(<PowerBlock />);
      const note = getByText('Power above 70% wears the laser tube faster.');
      const noteId = note.parentElement!.id;

      expect(noteId).toBeTruthy();
      expect(note.parentElement!.parentElement).toHaveAttribute('aria-live', 'polite');
      expect(container.querySelector('.warning-icon')).toHaveAttribute('aria-hidden', 'true');
    });

    test('is not shown on a high power model', () => {
      mockUseWorkarea.mockReturnValue('fhexa1');
      mockGetLayerElementByName.mockImplementation(() => createLayer(100));

      const { queryByText } = render(<PowerBlock />);

      expect(queryByText('Power above 70% wears the laser tube faster.')).not.toBeInTheDocument();
    });

    test('is not shown for a hidden layer', () => {
      const layers = { layer1: createLayer(80, 'none'), layer2: createLayer(5) };

      mockGetLayerElementByName.mockImplementation((name: string) => layers[name]);

      const { queryByText } = render(<PowerBlock />);

      expect(queryByText('Power above 70% wears the laser tube faster.')).not.toBeInTheDocument();
    });

    test('the modal uses the draft power instead of the layer', () => {
      useLayerStore.setState({ selectedLayers: ['layer1'] });
      mockGetLayerElementByName.mockImplementation(() => createLayer(10));

      const { queryByText } = render(<PowerBlock type="modal" />);

      // draft power is 87 in the panel store, the layer still holds 10
      expect(queryByText('Power above 70% wears the laser tube faster.')).toBeInTheDocument();
    });
  });

  test('onChange of value display should work correctly', () => {
    const { getByText } = render(<PowerBlock type="modal" />);

    expect(getByText('type: modal')).toBeInTheDocument();
    expect(mockChange).not.toHaveBeenCalled();
    expect(mockWriteDataLayer).not.toHaveBeenCalled();
    fireEvent.click(getByText('MockConfigValueDisplayButton'));
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange).toHaveBeenLastCalledWith({ configName: 'CUSTOM_PRESET_CONSTANT', power: 88 });
    expect(mockWriteDataLayer).not.toHaveBeenCalled();
    expect(mockBatchCommand).not.toHaveBeenCalled();
  });

  test('a typed power above the maximum is refused and explained', () => {
    const { getByTestId, getByText } = render(<PowerBlock />);

    expect(getByText('outOfRange: reject')).toBeInTheDocument();
    fireEvent.click(getByText('MockTypeAboveMax'));
    expect(mockChange).not.toHaveBeenCalled();
    expect(mockWriteDataLayer).not.toHaveBeenCalled();
    expect(mockAddCommandToHistory).not.toHaveBeenCalled();

    const note = getByText('Power unchanged. Enter a value within 0–100%.');

    expect(note.closest('[aria-live="polite"]')).toBeInTheDocument();
    expect(getByTestId('mock-value-display')).toHaveAttribute('aria-describedby', note.parentElement!.id);
  });

  test('a refused power keeps the mixed value of several layers', () => {
    mockUseConfigPanelStore.mockReturnValue({
      change: mockChange,
      power: { hasMultiValue: true, value: 87 },
      update: mockUpdate,
    });

    const { getByTestId, getByText } = render(<PowerBlock />);

    fireEvent.click(getByText('MockTypeAboveMax'));
    expect(getByTestId('mock-value-display')).toHaveAttribute('data-multi', 'true');
    expect(mockWriteDataLayer).not.toHaveBeenCalled();
  });

  test('text that is not a number is explained', () => {
    const { getByText } = render(<PowerBlock />);

    fireEvent.click(getByText('MockTypeText'));
    expect(getByText('Power unchanged. Enter a number.')).toBeInTheDocument();
    expect(mockWriteDataLayer).not.toHaveBeenCalled();
  });

  test('the refusal uses the Promark UV power range', () => {
    mockUseIsPromarkUV.mockReturnValue(true);
    mockUsePromarkLimit.mockReturnValue({ power: { max: 100, min: 15.6 } });
    mockUseConfigPanelStore.mockReturnValue({
      change: mockChange,
      frequency: { hasMultiValue: false, value: 40 },
      power: { hasMultiValue: false, value: 87 },
      update: mockUpdate,
    });

    const { getByText } = render(<PowerBlock />);

    fireEvent.click(getByText('MockTypeAboveMax'));
    expect(getByText('Power unchanged. Enter a value within 15.6–100%.')).toBeInTheDocument();
  });

  describe('help', () => {
    test('a help button after the title explains power', async () => {
      const { getByRole } = render(<PowerBlock />);
      const button = getByRole('button', { name: 'About Power' });

      expect(button.closest('.title')).toHaveTextContent('Power');
      fireEvent.click(button);
      await waitFor(() =>
        expect(document.querySelector('[id$="-popover"]')).toHaveTextContent(
          'Sets the laser output. Higher power can make a mark darker or deeper.',
        ),
      );
    });

    test('Promark UV reuses the frequency hint', () => {
      mockUseIsPromarkUV.mockReturnValue(true);
      mockUsePromarkLimit.mockReturnValue({ power: { max: 100, min: 15.5 } });
      mockUseConfigPanelStore.mockReturnValue({
        change: mockChange,
        frequency: { hasMultiValue: false, value: 120 },
        power: { hasMultiValue: false, value: 87 },
        update: mockUpdate,
      });

      const { getByRole } = render(<PowerBlock />);

      expect(getByRole('button', { name: 'About Power' })).toHaveAccessibleDescription(
        en.beambox.right_panel.laser_panel.frequency_hint_uv,
      );
    });

    test('on mobile the text is in the open editor and describes the input', () => {
      const { getByTestId, getByText, queryByRole } = render(
        <ObjectPanelContext value={{ activeKey: 'power' } as any}>
          <PowerBlock type="panel-item" />
        </ObjectPanelContext>,
      );
      const text = getByText('Sets the laser output. Higher power can make a mark darker or deeper.');

      expect(queryByRole('button', { name: 'About Power' })).toBeNull();
      expect(getByTestId('mock-value-display').getAttribute('aria-describedby')).toContain(text.id);
    });
  });
});

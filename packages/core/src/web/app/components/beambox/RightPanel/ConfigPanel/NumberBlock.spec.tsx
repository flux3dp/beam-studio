import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react';

import { setStorage } from '@mocks/@core/app/stores/storageStore';

const mockGetData = jest.fn();
const mockGetMultiSelectData = jest.fn();
const mockWriteDataLayer = jest.fn();
const mockGetLayerByName = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  CUSTOM_PRESET_CONSTANT: 'CUSTOM_PRESET_CONSTANT',
  getData: (...args) => mockGetData(...args),
  getMultiSelectData: (...args) => mockGetMultiSelectData(...args),
  presetRelatedConfigs: new Set(['speed']),
  timeRelatedConfigs: new Set(['kerf', 'speed']),
  writeDataLayer: (...args) => mockWriteDataLayer(...args),
}));

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getLayerByName: (...args) => mockGetLayerByName(...args),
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

const mockCreateEventEmitter = jest.fn();

jest.mock('@core/helpers/eventEmitterFactory', () => ({
  createEventEmitter: (...args) => mockCreateEventEmitter(...args),
}));

const mockEmit = jest.fn();

jest.mock('../contexts/ObjectPanelContext', () => ({
  ObjectPanelContext: React.createContext({ activeKey: null }),
}));

const mockInitState = jest.fn();

jest.mock('./initState', () => mockInitState);

const mockGetSelectedLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getSelectedLayers: () => mockGetSelectedLayers(),
}));

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';

import NumberBlock from './NumberBlock';

const mockUseConfigPanelStore = jest.fn();
const mockChange = jest.fn();

jest.mock('@core/app/stores/configPanel', () => ({
  useConfigPanelStore: (...args) => mockUseConfigPanelStore(...args),
}));

describe('test NumberBlock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSelectedLayers.mockReturnValue(['layer1', 'layer2']);
    mockCreateEventEmitter.mockReturnValueOnce({
      emit: mockEmit,
    });
    setStorage('default-units', 'mm');
    mockUseConfigPanelStore.mockReturnValue({
      change: mockChange,
      speed: { hasMultiValue: false, value: 87 },
    });
  });

  it('should render correctly', () => {
    const { container } = render(
      <NumberBlock
        configKey="speed"
        hasSlider
        id="id"
        max={100}
        min={0}
        precision={2}
        step={1}
        title="title"
        tooltip="tooltip"
        type="default"
        unit="mm"
      />,
    );

    expect(container).toMatchSnapshot();
  });

  it('should render correctly when type is panel-item', () => {
    const { container, rerender } = render(
      <NumberBlock
        configKey="speed"
        hasSlider
        id="id"
        max={100}
        min={0}
        precision={2}
        step={1}
        title="title"
        tooltip="tooltip"
        type="panel-item"
        unit="mm"
      />,
    );

    expect(container).toMatchSnapshot();

    rerender(
      <NumberBlock
        configKey="speed"
        hasSlider
        id="id"
        max={100}
        min={0}
        panelType="button"
        precision={2}
        step={1}
        title="title"
        tooltip="tooltip"
        type="panel-item"
        unit="mm"
      />,
    );
    expect(container).toMatchSnapshot();
  });

  it('should render correctly when unit is in inches', () => {
    setStorage('default-units', 'inches');

    const { getByText } = render(
      <NumberBlock
        configKey="speed"
        hasSlider
        id="id"
        max={100}
        min={0}
        precision={2}
        step={1}
        title="title"
        tooltip="tooltip"
        type="default"
        unit="mm"
      />,
    );

    expect(getByText('unit: in')).toBeInTheDocument();
  });

  it('should still use mm when forceUsePropsUnit set', () => {
    setStorage('default-units', 'inches');

    const { getByText } = render(
      <NumberBlock
        configKey="speed"
        forceUsePropsUnit
        hasSlider
        id="id"
        max={100}
        min={0}
        precision={2}
        step={1}
        title="title"
        tooltip="tooltip"
        type="default"
        unit="mm"
      />,
    );

    expect(getByText('unit: mm')).toBeInTheDocument();
  });

  it.each(['default', 'panel-item', 'modal'] as const)(
    'applies kerf with millimeter units and a single history entry in %s',
    (type) => {
      setStorage('default-units', 'inches');
      mockUseConfigPanelStore.mockReturnValue({ change: mockChange, kerf: { hasMultiValue: false, value: 0 } });
      mockGetLayerByName.mockImplementation((name) => name);

      const { getByText } = render(
        <ObjectPanelContext value={{ activeKey: 'kerf' } as React.ContextType<typeof ObjectPanelContext>}>
          <NumberBlock
            configKey="kerf"
            forceUsePropsUnit
            precision={3}
            step={0.01}
            title="Kerf"
            type={type}
            unit="mm"
          />
        </ObjectPanelContext>,
      );

      // The mobile UnitInput mock only renders its precision, not the unit suffix.
      expect(getByText(type === 'panel-item' ? 'precision: 3' : 'unit: mm')).toBeInTheDocument();
      fireEvent.change(document.body.querySelector('input')!, { target: { value: '0.185' } });
      expect(mockChange).toHaveBeenCalledWith({ kerf: 0.185 });
      expect(mockEmit).toHaveBeenCalledWith('SET_ESTIMATED_TIME', null);

      if (type === 'modal') {
        expect(mockWriteDataLayer).not.toHaveBeenCalled();
        expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      } else {
        expect(mockWriteDataLayer).toHaveBeenCalledTimes(2);
        expect(mockWriteDataLayer).toHaveBeenCalledWith('layer1', 'kerf', 0.185, { batchCmd });
        expect(mockWriteDataLayer).toHaveBeenCalledWith('layer2', 'kerf', 0.185, { batchCmd });
        expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      }
    },
  );

  test('persists an integer for a fractional pass count', () => {
    mockUseConfigPanelStore.mockReturnValue({ change: mockChange, repeat: { hasMultiValue: false, value: 1 } });
    mockGetLayerByName.mockReturnValue('layer');

    const { container } = render(
      <NumberBlock configKey="repeat" id="repeat" panelType="button" title="Pass Count" unit="×" />,
    );

    fireEvent.change(container.querySelector('input')!, { target: { value: '0.4' } });
    expect(mockChange).toHaveBeenCalledWith({ repeat: 0 });
    expect(mockWriteDataLayer).toHaveBeenCalledWith('layer', 'repeat', 0, { batchCmd });
  });

  test('should handle change correctly', () => {
    const { container } = render(
      <NumberBlock
        configKey="speed"
        hasSlider
        id="id"
        max={100}
        min={0}
        precision={2}
        step={1}
        title="title"
        tooltip="tooltip"
        type="default"
        unit="mm"
      />,
    );
    const input = container.querySelector('input');

    mockGetLayerByName.mockReturnValue('mock-layer');

    fireEvent.change(input, { target: { value: '50' } });
    expect(mockEmit).toHaveBeenCalledTimes(1);
    expect(mockEmit).toHaveBeenCalledWith('SET_ESTIMATED_TIME', null);
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockChange).toHaveBeenCalledWith({ configName: 'CUSTOM_PRESET_CONSTANT', speed: 50 });
    expect(mockBatchCommand).toHaveBeenCalledTimes(1);
    expect(mockBatchCommand).toHaveBeenCalledWith('Change speed');
    expect(mockWriteDataLayer).toHaveBeenCalledTimes(4);
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(1, 'mock-layer', 'speed', 50, { batchCmd });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(2, 'mock-layer', 'configName', 'CUSTOM_PRESET_CONSTANT', {
      batchCmd,
    });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(3, 'mock-layer', 'speed', 50, { batchCmd });
    expect(mockWriteDataLayer).toHaveBeenNthCalledWith(4, 'mock-layer', 'configName', 'CUSTOM_PRESET_CONSTANT', {
      batchCmd,
    });
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    expect(mockAddCommandToHistory).toHaveBeenCalledWith(batchCmd);
  });

  test('renders a warning as an announced note', () => {
    const { getByText } = render(
      <NumberBlock configKey="speed" id="id" title="title" type="default" unit="mm" warning="mock warning" />,
    );
    const note = getByText('mock warning').parentElement!;

    expect(note).toHaveClass('warning');
    expect(note.id).toBeTruthy();
    expect(note.parentElement).toHaveAttribute('aria-live', 'polite');
  });

  describe('help', () => {
    const renderBlock = (props: Partial<React.ComponentProps<typeof NumberBlock>> = {}) =>
      render(
        <NumberBlock
          configKey="speed"
          id="id"
          max={100}
          min={0}
          title="Pass Count"
          tooltip="How many times"
          type="default"
          unit="mm"
          {...props}
        />,
      );

    it('is a button named after the title that opens on click and closes on Escape', async () => {
      const { getByRole, queryByRole } = renderBlock();
      const button = getByRole('button', { name: 'About Pass Count' });

      expect(button).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(button);
      expect(button).toHaveAttribute('aria-expanded', 'true');
      await waitFor(() => expect(document.querySelector('[id$="-popover"]')).toHaveTextContent('How many times'));
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(queryByRole('button', { name: 'About Pass Count' })).toBe(button);
    });

    it('is the same in the modal and writes nothing', () => {
      const { getByRole } = renderBlock({ type: 'modal' });

      fireEvent.click(getByRole('button', { name: 'About Pass Count' }));
      expect(mockChange).not.toHaveBeenCalled();
      expect(mockWriteDataLayer).not.toHaveBeenCalled();
    });

    it('is plain text in the open mobile editor, read as the input description', () => {
      const { getByText, queryByRole } = render(
        <ObjectPanelContext value={{ activeKey: 'speed' } as any}>
          <NumberBlock configKey="speed" title="Pass Count" tooltip="How many times" type="panel-item" unit="mm" />
        </ObjectPanelContext>,
      );

      expect(queryByRole('button', { name: 'About Pass Count' })).toBeNull();
      expect(getByText('How many times')).toHaveClass('description');
    });

    it('sits above the keypad of a mobile number button, read as its description', () => {
      const { getByText, queryByRole } = render(
        <ObjectPanelContext value={{ activeKey: 'repeat' } as any}>
          <NumberBlock
            configKey="speed"
            id="repeat"
            panelType="button"
            title="Pass Count"
            tooltip="How many times"
            type="panel-item"
            unit="mm"
          />
        </ObjectPanelContext>,
      );
      const text = getByText('How many times');

      expect(queryByRole('button', { name: 'About Pass Count' })).toBeNull();
      expect(document.querySelector(`button[aria-describedby="${text.id}"]`)).not.toBeNull();
    });
  });
});

import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useConfigPanelStore } from '@core/app/stores/configPanel';

jest.mock('@core/helpers/layer/layer-config-helper', () => ({ getDefaultConfig: () => ({}) }));
jest.mock('@core/app/components/beambox/RightPanel/ConfigPanel/ParameterTitle', () => ({
  PRESET_TITLE_ID: 'preset-title',
}));

const mockShowMaterialTestGenerator = jest.fn();

jest.mock(
  '@core/app/components/Generators/showMaterialTestGenerator',
  () =>
    (...args: any[]) =>
      mockShowMaterialTestGenerator(...args),
);

const mockGetPickerContext = jest.fn();

jest.mock('./pickerContext', () => ({
  getPickerContext: (...args: any[]) => mockGetPickerContext(...args),
}));

const mockPickerProps = jest.fn();

jest.mock('./MaterialPicker', () => (props: any) => {
  mockPickerProps(props);

  return (
    <div data-testid="picker">
      <button onClick={() => props.onClose('applied')}>mock-apply</button>
      <button onClick={() => props.onClose('generator')}>mock-generator</button>
    </div>
  );
});

import MaterialPickerTrigger from './MaterialPickerTrigger';

describe('MaterialPickerTrigger', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockGetPickerContext.mockReturnValue({ blockReason: null });
    act(() => useConfigPanelStore.setState({ module: { value: LayerModule.LASER_UNIVERSAL } } as any));
  });

  afterEach(() => jest.useRealTimers());

  test('opens the picker by clicking the displayed preset', () => {
    render(<MaterialPickerTrigger currentLabel="Wood - 3mm Cutting" type="default" />);

    const button = screen.getByRole('button', { name: 'Choose material' });

    expect(screen.getByRole('group')).toHaveAttribute('aria-labelledby', 'preset-title');
    expect(button).toHaveAccessibleDescription('Wood - 3mm Cutting');
    expect(screen.queryByTestId('picker')).toBeNull();
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).toHaveTextContent('Wood - 3mm Cutting');
    fireEvent.click(screen.getByText('Wood - 3mm Cutting'));
    expect(mockPickerProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ onStage: undefined, showGenerator: true, type: 'default' }),
    );
  });

  test.each([
    ['a built-in shows its material’s swatch', { isDefault: true, key: 'wood_3mm_cutting' }, 'wood', true],
    ['a material without a photo shows its tile', { isDefault: true, key: 'acrylic_3mm_cutting' }, 'acrylic', false],
    ['a preset of My presets shows its tile', { name: 'Friday acrylic' }, 'custom', false],
    ['Custom shows a neutral tile', undefined, 'neutral', false],
  ])('%s beside the current preset', (_, currentPreset, tone, hasPhoto) => {
    const { container } = render(
      <MaterialPickerTrigger currentLabel="Current" currentPreset={currentPreset} type="default" />,
    );
    const tile = container.querySelector('[data-tone]')!;

    expect(tile).toHaveAttribute('data-tone', tone);
    expect(tile).toHaveAttribute('aria-hidden', 'true');
    expect(!!tile.querySelector('img')).toBe(hasPhoto);
    // decorative: the button is still described by the preset's name alone
    expect(screen.getByRole('button', { name: 'Choose material' })).toHaveAccessibleDescription('Current');
  });

  test.each(['Custom', 'Various Presets', 'Edelstahl – Schwarzweißgravur (Diodenlaser)', 'ステンレス鋼のモノクロ彫刻'])(
    'keeps the full value “%s” in the field and its focus hint',
    async (label) => {
      render(<MaterialPickerTrigger currentLabel={label} type="default" />);

      const button = screen.getByRole('button', { name: 'Choose material' });

      expect(button).toHaveTextContent(label);
      expect(button).toHaveAccessibleDescription(label);
      fireEvent.focus(button);
      await act(async () => {
        jest.runAllTimers();
      });
      expect(screen.getByRole('tooltip')).toHaveTextContent(`Choose material · ${label}`);
    },
  );

  test('names the action in the field when there is no current label', () => {
    render(<MaterialPickerTrigger type="modal" />);
    expect(screen.getByRole('button', { name: 'Choose material' })).toHaveTextContent('Choose material');
  });

  test('returns focus to Choose material when the picker closes', () => {
    render(<MaterialPickerTrigger currentLabel="Custom" type="default" />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose material' }));
    fireEvent.click(screen.getByRole('button', { name: 'mock-apply' }));
    expect(screen.queryByTestId('picker')).toBeNull();
    act(() => jest.runAllTimers());
    expect(screen.getByRole('button', { name: 'Choose material' })).toHaveFocus();
  });

  test('opens the Material Test Generator in place of the picker, and comes back on cancel', () => {
    render(<MaterialPickerTrigger currentLabel="Custom" type="default" />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose material' }));
    fireEvent.click(screen.getByRole('button', { name: 'mock-generator' }));
    expect(screen.queryByTestId('picker')).toBeNull();
    expect(mockShowMaterialTestGenerator).toHaveBeenCalledWith(false, expect.any(Function));
    act(() => mockShowMaterialTestGenerator.mock.calls[0][1]());
    expect(screen.getByRole('button', { name: 'Choose material' })).toHaveFocus();
  });

  test.each([
    ['mixed_modules', 'Select layers with the same laser module.'],
    ['no_laser_layer', 'Select a laser layer.'],
  ])('is disabled with the reason for %s', (blockReason, message) => {
    mockGetPickerContext.mockReturnValue({ blockReason });
    render(<MaterialPickerTrigger currentLabel="Various Presets" type="default" />);

    const button = screen.getByRole('button', { name: 'Choose material' });

    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(`Various Presets ${message}`);
  });

  test('is disabled while the layer settings are being read', () => {
    act(() => useConfigPanelStore.setState({ module: { value: undefined } } as any));
    render(<MaterialPickerTrigger type="default" />);
    expect(screen.getByRole('button', { name: 'Choose material' })).toBeDisabled();
    expect(screen.getByText('Reading layer settings…')).toBeInTheDocument();
  });

  test('hands the object modal’s preset handler to the picker, without the generator', () => {
    const onStage = jest.fn();

    render(<MaterialPickerTrigger currentLabel="Custom" onStage={onStage} type="modal" />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose material' }));
    expect(mockPickerProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ onStage, showGenerator: false, type: 'modal' }),
    );
  });

  test('on the phone it is a panel item that opens the picker and takes focus back', () => {
    const { container } = render(
      <MaterialPickerTrigger
        currentLabel="Wood - Engraving"
        currentPreset={{ isDefault: true, key: 'wood_engraving' }}
        type="panel-item"
      />,
    );

    expect(container.querySelector('img')).toHaveAttribute('src', 'core-img/materials/wood-board.jpg');

    const item = screen.getByRole('button', { name: 'Choose material' });

    expect(screen.getAllByRole('button')).toEqual([item]);
    expect(item).toHaveAccessibleDescription('Wood - Engraving');
    expect(item).toHaveTextContent('Preset');

    fireEvent.click(item);
    expect(mockPickerProps).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'panel-item' }));
    fireEvent.click(screen.getByRole('button', { name: 'mock-apply' }));
    act(() => jest.runAllTimers());
    expect(item).toHaveFocus();
  });
});

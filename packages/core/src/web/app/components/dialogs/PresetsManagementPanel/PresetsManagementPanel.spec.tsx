import React, { forwardRef } from 'react';

import { fireEvent, render, waitFor, within } from '@testing-library/react';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import presets from '@core/app/constants/presets';
import i18n from '@core/helpers/i18n';
import * as presetHelper from '@core/helpers/presets/preset-helper';
import type { Preset } from '@core/interfaces/ILayerConfig';

import PresetsManagementPanel from './PresetsManagementPanel';

const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args) => mockPopUp(...args),
  popUpError: (...args) => mockPopUpError(...args),
}));

const mockShowRadioSelectDialog = jest.fn();
const mockPromptDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  promptDialog: (...args) => mockPromptDialog(...args),
  showRadioSelectDialog: (...args) => mockShowRadioSelectDialog(...args),
}));

const mockUseWorkarea = jest.fn();

jest.mock('@core/helpers/hooks/useWorkarea', () => () => mockUseWorkarea());

const mockAddDialogComponent = jest.fn();
const mockIsIdExist = jest.fn();
const mockPopDialogById = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args) => mockAddDialogComponent(...args),
  isIdExist: (...args) => mockIsIdExist(...args),
  popDialogById: (...args) => mockPopDialogById(...args),
}));

const mockPostPresetChange = jest.fn();
const mockGetDefaultConfig = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getDefaultConfig: () => mockGetDefaultConfig(),
  postPresetChange: (...args) => mockPostPresetChange(...args),
}));

jest.mock('./Footer', () => ({ handleReset, handleSave, onClose }: any) => (
  <div>
    MockFooter
    <button id="footer-save" onClick={handleSave} type="button">
      handleSave
    </button>
    <button id="footer-reset" onClick={handleReset} type="button">
      handleReset
    </button>
    <button id="footer-close" onClick={onClose} type="button">
      onClose
    </button>
  </div>
));

jest.mock('./LaserInputs', () => ({ handleChange, isInch, lengthUnit, maxSpeed, minSpeed, preset }: any) => (
  <div>
    MockLaserInputs
    <p>preset: {JSON.stringify(preset)}</p>
    <p>maxSpeed: {maxSpeed}</p>
    <p>minSpeed: {minSpeed}</p>
    {isInch && <p>isInch</p>}
    <p>lengthUnit: {lengthUnit}</p>
    <input
      data-testid="power"
      onChange={(e) => handleChange('power', Number.parseInt(e.target.value, 10))}
      value={preset.power ?? 15}
    />
    <input
      data-testid="speed"
      onChange={(e) => handleChange('speed', Number.parseInt(e.target.value, 10))}
      value={preset.speed ?? 30}
    />
  </div>
));

jest.mock('./PrintingInputs', () => ({ handleChange, isInch, lengthUnit, maxSpeed, minSpeed, preset }: any) => (
  <div>
    MocPrintingInputs
    <p>preset: {JSON.stringify(preset)}</p>
    <p>maxSpeed: {maxSpeed}</p>
    <p>minSpeed: {minSpeed}</p>
    {isInch && <p>isInch</p>}
    <p>lengthUnit: {lengthUnit}</p>
    <input
      data-testid="ink"
      onChange={(e) => handleChange('ink', Number.parseInt(e.target.value, 10))}
      value={preset.ink ?? 3}
    />
    <input
      data-testid="multipass"
      onChange={(e) => handleChange('multipass', Number.parseInt(e.target.value, 10))}
      value={preset.multipass ?? 3}
    />
  </div>
));

jest.mock('./PresetList', () =>
  forwardRef<HTMLDivElement, any>(({ displayList, selected, setSelectedPreset, toggleHidePreset }: any, ref) => (
    <div ref={ref}>
      MockPresetList
      {displayList.map((preset: Preset) => (
        <div
          data-selected={preset === selected}
          id={preset.key || preset.name}
          key={preset.key || preset.name}
          onClick={() => setSelectedPreset(preset)}
        >
          {preset.name}
          <button
            id="hide"
            onClick={(e) => {
              e.stopPropagation();
              toggleHidePreset(preset);
            }}
            type="button"
          >
            hide
          </button>
        </div>
      ))}
    </div>
  )),
);

const mockOnClose = jest.fn();

describe('test PresetsManagementPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render correctly', () => {
    mockUseWorkarea.mockReturnValue('ado1');

    const { baseElement } = render(
      <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
    );

    expect(baseElement).toMatchSnapshot();
  });

  test('change value', () => {
    mockUseWorkarea.mockReturnValue('ado1');
    jest.spyOn(presetHelper, 'getAllPresets').mockReturnValue([
      { module: LayerModule.LASER_20W_DIODE, name: 'name1' },
      { isDefault: true, key: 'key2', module: LayerModule.LASER_20W_DIODE, name: 'name2' },
    ]);

    const { getByTestId } = render(
      <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
    );

    const powerInput = getByTestId('power');

    fireEvent.change(powerInput, { target: { value: '10' } });
    expect(powerInput).toHaveValue('10');

    const speedInput = getByTestId('speed');

    fireEvent.change(speedInput, { target: { value: '20' } });
    expect(speedInput).toHaveValue('20');
  });

  it('should render correctly with print module', () => {
    mockUseWorkarea.mockReturnValue('ado1');

    const { baseElement } = render(
      <PresetsManagementPanel currentModule={LayerModule.PRINTER} onClose={mockOnClose} />,
    );

    expect(baseElement).toMatchSnapshot();
  });

  test('import', async () => {
    const mockImportPresets = jest.spyOn(presetHelper, 'importPresets');
    const mockGetAllPresets = jest.spyOn(presetHelper, 'getAllPresets').mockReturnValue([
      { key: 'key1', module: LayerModule.LASER_20W_DIODE, name: 'name1' },
      { key: 'key2', module: LayerModule.LASER_20W_DIODE, name: 'name2' },
    ]);

    mockUseWorkarea.mockReturnValue('ado1');

    const { findByText, getByTitle } = render(
      <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
    );

    mockImportPresets.mockResolvedValue(true);
    mockGetAllPresets.mockReturnValue([
      { key: 'key1', module: LayerModule.LASER_20W_DIODE, name: 'name1' },
      { key: 'key2', module: LayerModule.LASER_20W_DIODE, name: 'name2' },
      { key: 'key3', module: LayerModule.LASER_20W_DIODE, name: 'name3' },
    ]);
    fireEvent.click(getByTitle('Import'));
    expect(mockImportPresets).toHaveBeenCalledTimes(1);
    expect(await findByText('name3')).toHaveAttribute('id', 'key3');
  });

  test('export', () => {
    jest.spyOn(presetHelper, 'getAllPresets').mockReturnValue([
      { key: 'key1', module: LayerModule.LASER_20W_DIODE, name: 'name1' },
      { key: 'key2', module: LayerModule.LASER_20W_DIODE, name: 'name2' },
    ]);

    const mockExportPresets = jest.spyOn(presetHelper, 'exportPresets');

    mockUseWorkarea.mockReturnValue('ado1');

    const { getByTestId, getByTitle } = render(
      <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
    );

    mockExportPresets.mockResolvedValue(undefined);

    const powerInput = getByTestId('power');

    fireEvent.change(powerInput, { target: { value: '10' } });
    expect(powerInput).toHaveValue('10');
    fireEvent.click(getByTitle('Export'));
    expect(mockExportPresets).toHaveBeenCalledTimes(1);
    expect(mockExportPresets).toHaveBeenLastCalledWith([
      { key: 'key1', module: LayerModule.LASER_20W_DIODE, name: 'name1', power: 10 },
      { key: 'key2', module: LayerModule.LASER_20W_DIODE, name: 'name2' },
    ]);
  });

  test('delete', async () => {
    jest.spyOn(presetHelper, 'getAllPresets').mockReturnValue([
      { key: 'key1', module: LayerModule.LASER_20W_DIODE, name: 'name1' },
      { key: 'key2', module: LayerModule.LASER_20W_DIODE, name: 'name2' },
    ]);
    mockUseWorkarea.mockReturnValue('ado1');

    const { baseElement, getByText } = render(
      <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
    );

    fireEvent.click(getByText('Delete'));
    expect(baseElement.querySelector('#key1')).toBeFalsy();
  });

  test('save', () => {
    jest.spyOn(presetHelper, 'getAllPresets').mockReturnValue([
      { key: 'key1', module: LayerModule.LASER_20W_DIODE, name: 'name1' },
      { key: 'key2', module: LayerModule.LASER_20W_DIODE, name: 'name2' },
    ]);

    const mockSavePresetList = jest.spyOn(presetHelper, 'savePresetList');

    mockUseWorkarea.mockReturnValue('ado1');

    const { getByRole, getByTestId } = render(
      <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
    );
    const powerInput = getByTestId('power');

    fireEvent.change(powerInput, { target: { value: '10' } });
    expect(powerInput).toHaveValue('10');
    fireEvent.click(getByRole('button', { name: 'handleSave' }));
    expect(mockSavePresetList).toHaveBeenCalledTimes(1);
    expect(mockSavePresetList).toHaveBeenLastCalledWith([
      { key: 'key1', module: LayerModule.LASER_20W_DIODE, name: 'name1', power: 10 },
      { key: 'key2', module: LayerModule.LASER_20W_DIODE, name: 'name2' },
    ]);
    expect(mockPostPresetChange).toHaveBeenCalledTimes(1);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  test('reset', () => {
    jest.spyOn(presetHelper, 'getAllPresets').mockReturnValue([
      { key: 'key1', module: LayerModule.LASER_20W_DIODE, name: 'name1' },
      { key: 'key2', module: LayerModule.LASER_20W_DIODE, name: 'name2' },
    ]);

    const mockResetPresetList = jest.spyOn(presetHelper, 'resetPresetList');

    mockUseWorkarea.mockReturnValue('ado1');
    mockPopUp.mockImplementation(({ onConfirm }) => onConfirm());

    const { getByRole } = render(
      <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
    );

    fireEvent.click(getByRole('button', { name: 'handleReset' }));
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenLastCalledWith({
      buttonType: 'CONFIRM_CANCEL',
      message: i18n.lang.beambox.right_panel.laser_panel.preset_management.sure_to_reset,
      onConfirm: expect.any(Function),
      type: 'WARNING',
    });
    expect(mockResetPresetList).toHaveBeenCalledTimes(1);
    expect(mockPostPresetChange).toHaveBeenCalledTimes(1);
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  test('close', () => {
    mockUseWorkarea.mockReturnValue('ado1');

    const { getByRole } = render(
      <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
    );

    fireEvent.click(getByRole('button', { name: 'onClose' }));
    expect(mockPostPresetChange).not.toHaveBeenCalled();
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  describe('built-in presets', () => {
    const tManagement = i18n.lang.beambox.right_panel.laser_panel.preset_management;
    const readOnlyText = i18n.lang.beambox.right_panel.laser_panel.do_not_adjust_default_para;
    const builtIns = (): Preset[] => [
      { hide: false, isDefault: true, key: 'pre1', name: 'Preset 1' },
      { hide: false, isDefault: true, key: 'stainless_steel_bw_engraving_diode', name: 'Metal - Engraving (Diode)' },
      { module: LayerModule.LASER_UNIVERSAL, name: 'custom1', power: 10, speed: 20 },
    ];

    beforeAll(() => {
      // the mocked catalogue lacks these two
      presets.stainless_steel_bw_engraving_diode = {
        fbm1: { [LayerModule.LASER_UNIVERSAL]: { power: 100, speed: 10 } },
      };
      presets.test_dpi = {
        fbm1: { [LayerModule.LASER_UNIVERSAL]: { dpiOverrides: { high: { power: 20 } }, power: 50, speed: 100 } },
      };
    });

    afterAll(() => {
      delete presets.stainless_steel_bw_engraving_diode;
      delete presets.test_dpi;
    });

    beforeEach(() => {
      mockUseWorkarea.mockReturnValue('fbm1');
      jest.spyOn(presetHelper, 'getAllPresets').mockReturnValue(builtIns());
    });

    test('explain read-only state and offer duplicate', () => {
      const { getByRole, getByTestId, getByText, queryByTestId, queryByText } = render(
        <PresetsManagementPanel currentModule={LayerModule.LASER_UNIVERSAL} onClose={mockOnClose} />,
      );

      const text = getByText(readOnlyText);

      expect(getByTestId('duplicate')).toHaveTextContent(tManagement.duplicate_as_custom);
      expect(getByRole('group')).toHaveAttribute('aria-describedby', text.id);

      // the diode preset keeps the explanation but cannot be copied
      fireEvent.click(getByText('Metal - Engraving (Diode)'));
      expect(getByText(readOnlyText)).toBeInTheDocument();
      expect(queryByTestId('duplicate')).not.toBeInTheDocument();

      // a custom preset has neither
      fireEvent.click(getByText('custom1'));
      expect(queryByText(readOnlyText)).not.toBeInTheDocument();
      expect(queryByTestId('duplicate')).not.toBeInTheDocument();
      expect(getByRole('group')).not.toHaveAttribute('aria-describedby');
    });

    test('duplicate rejects blank and used names', () => {
      const { baseElement, getByTestId } = render(
        <PresetsManagementPanel currentModule={LayerModule.LASER_UNIVERSAL} onClose={mockOnClose} />,
      );

      fireEvent.click(getByTestId('duplicate'));
      expect(mockPromptDialog).toHaveBeenCalledTimes(1);

      const { caption, message, onYes } = mockPromptDialog.mock.calls[0][0];

      expect(caption).toBe(tManagement.new_preset_name);
      expect(message).toBeUndefined();
      expect(onYes('   ')).toBe(false);
      expect(mockPopUpError).not.toHaveBeenCalled();
      // names and keys of every preset count, hidden ones included
      expect(onYes(' custom1 ')).toBe(false);
      expect(onYes('pre1')).toBe(false);
      expect(mockPopUpError).toHaveBeenCalledTimes(2);
      expect(mockPopUpError).toHaveBeenLastCalledWith({
        message: i18n.lang.beambox.right_panel.laser_panel.existing_name,
      });
      expect(baseElement.querySelectorAll('[data-selected]')).toHaveLength(3);
    });

    test('deleting a draft frees its name without carrying changes into a new copy', async () => {
      const { findByText, getByTestId, getByText } = render(
        <PresetsManagementPanel currentModule={LayerModule.LASER_UNIVERSAL} onClose={mockOnClose} />,
      );

      fireEvent.click(getByText('custom1', { selector: '[data-selected]' }));
      fireEvent.change(getByTestId('power'), { target: { value: '87' } });
      fireEvent.click(getByTestId('delete'));
      fireEvent.click(getByText('Preset 1', { selector: '[data-selected]' }));
      fireEvent.click(getByTestId('duplicate'));
      expect(mockPromptDialog.mock.calls[0][0].onYes('custom1')).toBe(true);
      expect(await findByText('custom1', { selector: '[data-selected]' })).toHaveAttribute('data-selected', 'true');
      expect(getByTestId('power')).toHaveValue('30');
    });

    test('duplicate copies the displayed values into an editable custom preset', async () => {
      const mockSavePresetList = jest.spyOn(presetHelper, 'savePresetList');
      const { findByText, getByRole, getByTestId, queryByText } = render(
        <PresetsManagementPanel currentModule={LayerModule.LASER_UNIVERSAL} onClose={mockOnClose} />,
      );

      fireEvent.click(getByTestId('duplicate'));

      const { onYes } = mockPromptDialog.mock.calls[0][0];

      expect(onYes('  my copy ')).toBe(true);
      expect(await findByText('my copy', { selector: '[data-selected]' })).toHaveAttribute('data-selected', 'true');
      expect(queryByText(i18n.lang.beambox.right_panel.laser_panel.do_not_adjust_default_para)).toBeNull();
      // the fbm1 values of pre1, without the built-in identity
      expect(queryByText(`preset: ${JSON.stringify({ name: 'my copy', power: 30, speed: 30 })}`)).toBeTruthy();

      const powerInput = getByTestId('power');

      fireEvent.change(powerInput, { target: { value: '30' } });
      expect(powerInput).toHaveValue('30');
      // nothing is stored until Save and Exit
      expect(mockSavePresetList).not.toHaveBeenCalled();
      fireEvent.click(getByRole('button', { name: 'handleSave' }));
      expect(mockSavePresetList).toHaveBeenLastCalledWith([...builtIns(), { name: 'my copy', power: 30, speed: 30 }]);
    });

    test('duplicate of a preset with resolution overrides explains the fixed values', async () => {
      jest
        .spyOn(presetHelper, 'getAllPresets')
        .mockReturnValue([{ hide: false, isDefault: true, key: 'test_dpi', name: 'Test DPI' }]);

      const { findByText, getByTestId } = render(
        <PresetsManagementPanel currentModule={LayerModule.LASER_UNIVERSAL} onClose={mockOnClose} />,
      );

      fireEvent.click(getByTestId('duplicate'));

      const { message, onYes } = mockPromptDialog.mock.calls[0][0];

      expect(message).toBe(tManagement.copy_fixed_values);
      onYes('fixed');
      // the copy keeps the shown values only, at every resolution
      expect(await findByText(`preset: ${JSON.stringify({ name: 'fixed', power: 50, speed: 100 })}`)).toBeTruthy();
    });
  });

  describe('unsaved changes', () => {
    const tManagement = i18n.lang.beambox.right_panel.laser_panel.preset_management;
    const customs = (): Preset[] => [
      { module: LayerModule.LASER_20W_DIODE, name: 'name1', power: 15 },
      { module: LayerModule.LASER_20W_DIODE, name: 'name2' },
    ];

    beforeEach(() => {
      mockPopUp.mockReset();
      mockUseWorkarea.mockReturnValue('ado1');
      jest.spyOn(presetHelper, 'getAllPresets').mockReturnValue(customs());
    });

    test('an edit asks before Cancel drops it', () => {
      const mockSavePresetList = jest.spyOn(presetHelper, 'savePresetList');
      const { getByRole, getByTestId } = render(
        <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
      );

      fireEvent.change(getByTestId('power'), { target: { value: '10' } });
      fireEvent.click(getByRole('button', { name: 'onClose' }));
      expect(mockOnClose).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenLastCalledWith({
        buttonLabels: [i18n.lang.image_edit_panel.discard, i18n.lang.image_edit_panel.keep_editing],
        callbacks: [mockOnClose, expect.any(Function)],
        id: 'presets-management-discard',
        message: tManagement.discard_confirm,
        onClose: expect.any(Function),
        primaryButtonIndex: 1,
      });

      // Keep editing
      const { callbacks } = mockPopUp.mock.calls[0][0];

      callbacks[1]();
      expect(mockOnClose).not.toHaveBeenCalled();
      expect(getByTestId('power')).toHaveValue('10');

      // the close button asks too; Discard closes without saving
      fireEvent.click(getByRole('button', { name: 'Close' }));
      expect(mockPopUp).toHaveBeenCalledTimes(2);
      mockPopUp.mock.calls[1][0].callbacks[0]();
      expect(mockOnClose).toHaveBeenCalledTimes(1);
      expect(mockSavePresetList).not.toHaveBeenCalled();
    });

    test('a reverted edit closes directly', () => {
      const { getByRole, getByTestId } = render(
        <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
      );

      fireEvent.change(getByTestId('power'), { target: { value: '10' } });
      fireEvent.change(getByTestId('power'), { target: { value: '15' } });
      // back to the stored value: nothing to lose
      fireEvent.click(getByRole('button', { name: 'onClose' }));
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    test('the eye counts, unless toggled back', () => {
      const { getByRole, getByText } = render(
        <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
      );

      fireEvent.click(within(getByText('name2')).getByRole('button', { name: 'hide' }));
      fireEvent.click(getByRole('button', { name: 'onClose' }));
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockOnClose).not.toHaveBeenCalled();

      fireEvent.click(within(getByText('name2')).getByRole('button', { name: 'hide' }));
      fireEvent.click(getByRole('button', { name: 'onClose' }));
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockOnClose).toHaveBeenCalledTimes(1);
      // the draft did not touch the stored list
      expect(presetHelper.getAllPresets()).toEqual(customs());
    });

    test('selecting and deleting', () => {
      const { getByRole, getByText } = render(
        <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
      );

      fireEvent.click(getByText('name2'));
      fireEvent.click(getByRole('button', { name: 'onClose' }));
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockOnClose).toHaveBeenCalledTimes(1);

      fireEvent.click(getByText('Delete'));
      fireEvent.click(getByRole('button', { name: 'onClose' }));
      expect(mockPopUp).toHaveBeenCalledTimes(1);
    });

    test('Import sets a new baseline', async () => {
      const mockImportPresets = jest.spyOn(presetHelper, 'importPresets').mockResolvedValue(true);
      const { findByText, getByRole, getByTestId, getByTitle } = render(
        <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
      );

      fireEvent.change(getByTestId('power'), { target: { value: '10' } });
      jest
        .spyOn(presetHelper, 'getAllPresets')
        .mockReturnValue([...customs(), { module: LayerModule.LASER_20W_DIODE, name: 'name3' }]);
      fireEvent.click(getByTitle('Import'));
      expect(mockImportPresets).toHaveBeenCalledTimes(1);
      expect(await findByText('name3')).toBeInTheDocument();
      fireEvent.click(getByRole('button', { name: 'onClose' }));
      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });
  });

  test('add preset', async () => {
    jest.spyOn(presetHelper, 'getAllPresets').mockReturnValue([
      { key: 'key1', module: LayerModule.LASER_20W_DIODE, name: 'name1' },
      { key: 'key2', module: LayerModule.LASER_20W_DIODE, name: 'name2' },
    ]);
    mockUseWorkarea.mockReturnValue('ado1');

    const { baseElement, getByText } = render(
      <PresetsManagementPanel currentModule={LayerModule.LASER_20W_DIODE} onClose={mockOnClose} />,
    );

    mockShowRadioSelectDialog.mockImplementation(({ options }) => options[0].value);
    mockPromptDialog.mockImplementation(({ onYes }) => {
      expect(onYes('   ')).toBe(false);
      expect(onYes(' name1  ')).toBe(false);
      expect(onYes(' new_preset_name ')).toBe(true);
    });
    fireEvent.click(getByText(i18n.lang.beambox.right_panel.laser_panel.preset_management.add_new));
    await waitFor(() => {
      expect(baseElement.querySelector('#new_preset_name')).toBeTruthy();
    });
  });
});

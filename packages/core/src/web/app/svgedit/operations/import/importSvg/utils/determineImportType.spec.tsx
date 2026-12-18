import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';
import { sprintf } from 'sprintf-js';

import RadioSelectDialog from '@core/app/components/dialogs/RadioSelectDialog';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import langTw from '@core/app/lang/zh-tw';
import i18n from '@core/helpers/i18n';
import type { ImportType } from '@core/interfaces/ImportSvg';

const mockShowRadioSelectDialog = jest.fn();
const mockOpen = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showRadioSelectDialog: (...args: unknown[]) => mockShowRadioSelectDialog(...args),
}));
jest.mock('@core/implementations/browser', () => ({ open: (...args: unknown[]) => mockOpen(...args) }));

import { determineImportType } from './determineImportType';
import type { SvgSource } from './detectSvgSource';

describe('determineImportType', () => {
  const laser = LayerModule.LASER_10W_DIODE;
  const { lang } = i18n;
  const hints = lang.beambox.popup.import_svg;

  beforeEach(() => {
    jest.clearAllMocks();
    mockShowRadioSelectDialog.mockResolvedValue('layer');

    // The dialog stores its selection under a dynamic key outside the fixed preference schema.
    const preferences = { ...useGlobalPreferenceStore.getState(), '1-import-type': 'color' } as const;

    jest.spyOn(useGlobalPreferenceStore, 'getState').mockReturnValue(preferences);
  });

  afterEach(() => jest.restoreAllMocks());

  test.each<[SvgSource, string, string]>([
    ['illustrator', 'Adobe Illustrator', '4405279401487'],
    ['affinity', 'Affinity Designer', '360001558716'],
    ['inkscape', 'Inkscape', '4405279437839'],
  ])('opens the %s guide and preserves the selected layering option', async (source, name, article) => {
    await expect(determineImportType(undefined, laser, false, lang, source)).resolves.toBe('layer');

    const props = mockShowRadioSelectDialog.mock.calls[0][0];
    const onOk = jest.fn();
    const onCancel = jest.fn();
    const { getByRole } = render(<RadioSelectDialog<ImportType> {...props} onCancel={onCancel} onOk={onOk} />);
    const link = getByRole('link', { name: sprintf(lang.beambox.popup.import_svg.export_guide, name) });
    const url = `https://support.flux3dp.com/hc/en-us/articles/${article}`;

    expect(link).toHaveAttribute('href', url);
    expect(getByRole('radio', { name: lang.beambox.popup.layer_by_color })).toBeChecked();
    fireEvent.click(getByRole('radio', { name: lang.beambox.popup.nolayer }));
    fireEvent.click(link);
    expect(mockOpen).toHaveBeenCalledWith(url);
    expect(onOk).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(getByRole('dialog')).toBeInTheDocument();
    expect(getByRole('radio', { name: lang.beambox.popup.nolayer })).toBeChecked();
    expect(getByRole('radio', { name: lang.beambox.popup.layer_by_color })).toHaveAccessibleDescription(
      hints.by_color_hint,
    );
    fireEvent.click(getByRole('button', { name: lang.alert.ok }));
    expect(onOk).toHaveBeenCalledWith('nolayer');
  });

  test.each<[SvgSource, string, string]>([
    ['illustrator', 'Adobe Illustrator', '4405279401487'],
    ['affinity', 'Affinity Designer', '360001558716'],
    ['inkscape', 'Inkscape', '4405279437839'],
  ])('uses Traditional Chinese copy and URL for %s', async (source, name, article) => {
    await determineImportType(undefined, laser, false, langTw, source);

    const { getByRole } = render(mockShowRadioSelectDialog.mock.calls[0][0].description);
    const link = getByRole('link');
    const url = `https://support.flux3dp.com/hc/zh-tw/articles/${article}`;

    expect(link.textContent).toBe(`了解更多關於 ${name} 的匯出方式`);
    expect(link).toHaveAttribute('href', url);
    fireEvent.click(link);
    expect(mockOpen).toHaveBeenCalledWith(url);
  });

  test('omits the guide for unknown sources and retains the available options and defaults', async () => {
    await determineImportType(undefined, laser, false, lang);
    expect(mockShowRadioSelectDialog).toHaveBeenCalledWith({
      defaultValue: 'color',
      description: undefined,
      id: '1-import-type',
      options: [
        { description: hints.by_layer_hint, label: lang.beambox.popup.layer_by_layer, value: 'layer' },
        { description: hints.by_color_hint, label: lang.beambox.popup.layer_by_color, value: 'color' },
        { description: expect.anything(), label: lang.beambox.popup.nolayer, value: 'nolayer' },
      ],
      title: lang.beambox.popup.select_import_method,
    });
  });

  test.each([
    ['layer', lang.beambox.popup.layer_by_layer],
    ['color', lang.beambox.popup.layer_by_color],
    ['nolayer', lang.beambox.popup.nolayer],
  ])('shows the fill warning without a preview and confirms %s unchanged', async (value, label) => {
    await determineImportType(undefined, laser, false, lang);

    const props = mockShowRadioSelectDialog.mock.calls[0][0];
    const onOk = jest.fn();
    const { getByRole, getByText } = render(
      <RadioSelectDialog<ImportType> {...props} onCancel={jest.fn()} onOk={onOk} />,
    );
    const single = getByRole('radio', { name: lang.beambox.popup.nolayer });

    expect(single).not.toBeChecked();
    expect(single).toHaveAccessibleDescription(hints.single_layer_outline_hint);
    await waitFor(() => expect(getByText(hints.single_layer_outline_hint)).toBeVisible());
    fireEvent.click(getByRole('radio', { name: label }));
    fireEvent.click(getByRole('button', { name: lang.alert.ok }));
    expect(onOk).toHaveBeenCalledWith(value);
  });

  test('keeps the warning visible and allows cancel when Single Layer was remembered', async () => {
    const preferences = { ...useGlobalPreferenceStore.getState(), '1-import-type': 'nolayer' } as const;

    jest.mocked(useGlobalPreferenceStore.getState).mockReturnValue(preferences);
    await determineImportType(undefined, laser, false, langTw);

    const props = mockShowRadioSelectDialog.mock.calls[0][0];
    const onCancel = jest.fn();
    const onOk = jest.fn();
    const { getByRole, getByText } = render(
      <RadioSelectDialog<ImportType> {...props} onCancel={onCancel} onOk={onOk} />,
    );
    const single = getByRole('radio', { name: langTw.beambox.popup.nolayer });

    expect(single).toBeChecked();
    expect(single).toHaveFocus();
    await waitFor(() => expect(getByText(langTw.beambox.popup.import_svg.single_layer_outline_hint)).toBeVisible());
    fireEvent.click(getByRole('button', { name: lang.alert.cancel }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onOk).not.toHaveBeenCalled();
  });

  test('mounts the real artwork presentation only for SVG and confirms the visible valid fallback', async () => {
    const doc = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg"/>', 'image/svg+xml');
    const preferences = { ...useGlobalPreferenceStore.getState(), '1-import-type': 'unavailable' } as const;

    jest.mocked(useGlobalPreferenceStore.getState).mockReturnValue(preferences);
    await determineImportType(undefined, laser, false, lang, undefined, doc);

    const props = mockShowRadioSelectDialog.mock.calls[0][0];
    const onOk = jest.fn();
    const { getByRole } = render(<RadioSelectDialog<ImportType> {...props} onCancel={jest.fn()} onOk={onOk} />);

    expect(getByRole('radio', { name: lang.beambox.popup.layer_by_layer })).toBeChecked();
    fireEvent.click(getByRole('button', { name: lang.topmenu.file.import }));
    expect(onOk).toHaveBeenCalledWith('layer');

    await determineImportType(undefined, laser, true, lang, undefined, doc);
    expect(mockShowRadioSelectDialog.mock.calls[1][0].presentation).toBeUndefined();
  });

  test('does not attach an SVG tutorial to AI conversion', async () => {
    await determineImportType(undefined, laser, true, lang, 'illustrator');
    expect(mockShowRadioSelectDialog.mock.calls[0][0]).toMatchObject({
      description: undefined,
      id: '1-skip-by-layer-import-type',
      options: [
        { description: hints.by_color_hint, label: lang.beambox.popup.layer_by_color, value: 'color' },
        { description: expect.anything(), label: lang.beambox.popup.nolayer, value: 'nolayer' },
      ],
    });
  });

  test.each([LayerModule.PRINTER, LayerModule.PRINTER_4C])(
    'keeps the existing printing choices for %s',
    async (mod) => {
      await determineImportType(undefined, mod, false, lang, 'inkscape');
      expect(mockShowRadioSelectDialog.mock.calls[0][0].options).toEqual([
        { description: hints.by_layer_hint, label: lang.beambox.popup.layer_by_layer, value: 'layer' },
        { description: hints.single_layer_hint, label: lang.beambox.popup.nolayer, value: 'nolayer' },
      ]);
    },
  );

  test('does not create a dialog for an explicit type or a single available option', async () => {
    await expect(determineImportType('color', laser, false, lang, 'illustrator')).resolves.toBe('color');
    await expect(determineImportType(undefined, LayerModule.PRINTER, true, lang, 'inkscape')).resolves.toBe('nolayer');
    expect(mockShowRadioSelectDialog).not.toHaveBeenCalled();
  });
});

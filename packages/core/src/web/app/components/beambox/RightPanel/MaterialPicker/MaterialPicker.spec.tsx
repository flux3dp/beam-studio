import React from 'react';

import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import type { Preset } from '@core/interfaces/ILayerConfig';

// the real preset resolution and layer reads, without the editor they would otherwise load
jest.mock('@core/helpers/layer/layer-config-helper', () =>
  jest.requireActual('@core/helpers/layer/layer-config-helper'),
);
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({
  getModulesTranslations: () => ({ 1: '10W Diode Laser', 2: '20W Diode Laser', 15: 'Laser' }),
}));

const mockLayers: Record<string, Element> = {};

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (name: string) => mockLayers[name] ?? null,
}));
jest.mock('@core/app/stores/layer/layerStore', () => {
  const { create } = jest.requireActual('zustand');

  return { useLayerStore: create(() => ({ selectedLayers: ['Outline'] })) };
});

const mockList: { current: Preset[] } = { current: [] };

jest.mock('@core/helpers/presets/preset-helper', () => ({
  getPresetModel: (model: string) => model,
  getPresetsList: () => mockList.current,
  usePresetList: () => mockList.current,
}));

const mockApplyMaterialPreset = jest.fn();

jest.mock('./applyMaterialPreset', () => ({
  applyMaterialPreset: (...args: any[]) => mockApplyMaterialPreset(...args),
}));

import { useLayerStore } from '@core/app/stores/layer/layerStore';

import MaterialPicker from './MaterialPicker';

const builtin = (key: string, name: string, values: Partial<Preset>): Preset => ({
  hide: false,
  isDefault: true,
  key,
  name,
  ...values,
});

// what getPresetsList('fbm1') gives, with the values of presets.ts
const beamoList: Preset[] = [
  builtin('wood_3mm_cutting', 'Wood - 3mm Cutting', { power: 45, speed: 5 }),
  builtin('wood_5mm_cutting', 'Wood - 5mm Cutting', { power: 55, repeat: 2, speed: 4 }),
  builtin('wood_engraving', 'Wood - Engraving', { power: 25, speed: 150 }),
  builtin('acrylic_3mm_cutting', 'Acrylic - 3mm Cutting', { power: 55, speed: 4 }),
  builtin('steel_engraving_spray_engraving', 'Stainless Steel with Spray - Engraving', { power: 50, speed: 80 }),
  builtin('stainless_steel_bw_engraving_diode', 'Stainless Steel with Spray - Engraving (Diode Laser)', {
    power: 100,
    speed: 10,
  }),
  { name: 'Friday acrylic', power: 30, repeat: 2, speed: 10 },
];

const addLayer = (name: string, attrs: Record<string, string> = {}) => {
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  Object.entries({ 'data-dpi': 'medium', 'data-module': '15', ...attrs }).forEach(([key, value]) =>
    layer.setAttribute(key, value),
  );
  mockLayers[name] = layer;

  return layer;
};

const setPanel = (configName: string, extra: Record<string, unknown> = {}) =>
  act(() =>
    useConfigPanelStore.setState({
      configName: { value: configName },
      diode: { value: 0 },
      dpi: { value: 'medium' },
      module: { value: LayerModule.LASER_UNIVERSAL },
      ...extra,
    } as any),
  );

const mockOnClose = jest.fn();
const mockOnStage = jest.fn();
const renderPicker = (props: Partial<React.ComponentProps<typeof MaterialPicker>> = {}) =>
  render(<MaterialPicker onClose={mockOnClose} type="default" {...props} />);

const dialog = () => screen.getByRole('dialog');
const search = () => screen.getByRole('textbox', { name: 'Search materials and presets' });
const group = (name: string) => within(dialog()).getByRole('radiogroup', { name });
const choice = (groupName: string, name: string) => within(group(groupName)).getByRole('radio', { name });
const choiceNames = (groupName: string) =>
  within(group(groupName))
    .getAllByRole('radio')
    .map((r) => r.closest('label')!.textContent);
const apply = () => within(dialog()).getByRole('button', { name: /^Apply to|^Use these settings/ });
const preview = () => document.querySelector('[class*="preview-head"]') as HTMLElement;
const reviewValues = () =>
  Object.fromEntries(
    Array.from(document.querySelectorAll('[data-key]')).map((el) => [
      el.getAttribute('data-key'),
      el.querySelector('dd')!.textContent,
    ]),
  );

describe('MaterialPicker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(mockLayers).forEach((name) => delete mockLayers[name]);
    addLayer('Outline');
    addLayer('Name');
    mockList.current = beamoList;
    useDocumentStore.setState({ 'enable-diode': false, workarea: 'fbm1' });
    useStorageStore.getState().set('default-units', 'mm');
    act(() => useLayerStore.setState({ selectedLayers: ['Outline'] }));
    setPanel(' ');
    mockApplyMaterialPreset.mockReturnValue('applied');
  });

  test('M1: every preset on the first level; Wood 3 mm · Cutting shows the beamo values and applies to that layer only', () => {
    renderPicker();
    expect(dialog()).toHaveTextContent('Choose material');
    expect(dialog()).toHaveTextContent('beamo · Outline');
    expect(search()).toHaveFocus();
    // My presets first, then each material in the order of its first preset in the list
    expect(
      within(dialog())
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual(['My presets', 'Wood', 'Acrylic', 'Stainless Steel with Spray']);
    // no second level: the presets of every material are listed right away
    expect(within(dialog()).getAllByRole('radio')).toHaveLength(beamoList.length);
    expect(choiceNames('Wood')).toEqual(['3 mm · Cutting', '5 mm · Cutting', 'Engraving']);
    expect(within(dialog()).queryByRole('button', { name: 'Preset list' })).toBeNull();
    expect(within(dialog()).queryByRole('button', { name: 'Back' })).toBeNull();
    // nothing chosen for the user while the layer has no preset of the list
    expect(
      within(dialog())
        .getAllByRole('radio')
        .some((r) => (r as HTMLInputElement).checked),
    ).toBe(false);
    expect(apply()).toBeDisabled();
    expect(dialog()).toHaveTextContent('Choose a preset to see the settings it applies.');
    expect(dialog()).toHaveTextContent('Thickness missing? Only published thicknesses are listed.');

    fireEvent.click(choice('Wood', '3 mm · Cutting'));
    expect(choice('Wood', '3 mm · Cutting')).toBeChecked();
    expect(preview()).toHaveTextContent('Wood3 mm · Cutting');
    expect(reviewValues()).toEqual({ power: '45 %', repeat: '1', speed: '5 mm/s' });
    expect(screen.getByRole('status')).toHaveTextContent('Wood · 3 mm · Cutting');
    expect(apply()).toHaveTextContent('Apply to layer');
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).toHaveBeenCalledTimes(1);
    expect(mockApplyMaterialPreset).toHaveBeenCalledWith(['Outline'], beamoList[0]);
    expect(mockOnClose).toHaveBeenCalledWith('applied');
  });

  test('M1: Wood engraving says its thickness is unspecified and asks for none', () => {
    renderPicker();
    fireEvent.click(choice('Wood', 'Engraving'));
    expect(preview()).toHaveTextContent('Thickness unspecified · Engraving');
    expect(reviewValues()).toEqual({ power: '25 %', repeat: '1', speed: '150 mm/s' });
    expect(within(dialog()).queryByRole('spinbutton')).toBeNull();
  });

  test('shows each material’s swatch, and the My presets tile', () => {
    renderPicker();

    const swatch = (name: string) =>
      within(dialog()).getByRole('heading', { name }).querySelector('img')?.getAttribute('src');

    expect(swatch('Wood')).toBe('core-img/materials/wood-board.jpg');
    expect(swatch('Stainless Steel with Spray')).toBe('core-img/materials/stainless-steel.jpg');
    expect(swatch('Acrylic')).toBe('core-img/materials/acrylic.jpg');
    expect(
      within(dialog()).getByRole('heading', { name: 'My presets' }).querySelector('[data-tone="custom"]'),
    ).not.toBeNull();
  });

  test('Cancel, Close and Escape write nothing', () => {
    renderPicker();
    fireEvent.click(choice('Wood', '3 mm · Cutting'));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(mockOnClose).toHaveBeenLastCalledWith('cancelled');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Close' }));
    expect(mockOnClose).toHaveBeenLastCalledWith('cancelled');
    fireEvent.keyDown(dialog(), { key: 'Escape', keyCode: 27 });
    expect(mockOnClose).toHaveBeenCalledTimes(3);
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
  });

  test('starts on the layer’s current preset, with its settings in view', () => {
    setPanel('wood_5mm_cutting');
    renderPicker();
    expect(choice('Wood', '5 mm · Cutting')).toBeChecked();
    expect(search()).toHaveFocus();
    expect(reviewValues()).toEqual({ power: '55 %', repeat: '2', speed: '4 mm/s' });
    expect(apply()).toBeEnabled();
  });

  test('M2: one Apply for every selected layer', () => {
    act(() => useLayerStore.setState({ selectedLayers: ['Outline', 'Name'] }));
    renderPicker();
    expect(dialog()).toHaveTextContent('beamo · 2 layers');
    fireEvent.click(choice('Wood', '3 mm · Cutting'));
    expect(apply()).toHaveTextContent('Apply to 2 layers');
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).toHaveBeenCalledWith(['Outline', 'Name'], beamoList[0]);
  });

  test('M4: a thickness in the search narrows the rows; one match is chosen and stays chosen', () => {
    renderPicker();
    fireEvent.change(search(), { target: { value: '3 mm' } });
    expect(screen.getByRole('status')).toHaveTextContent('2 results');
    expect(choiceNames('Wood')).toEqual(['3 mm · Cutting']);
    expect(choiceNames('Acrylic')).toEqual(['3 mm · Cutting']);
    expect(within(dialog()).queryByRole('radiogroup', { name: 'Stainless Steel with Spray' })).toBeNull();
    // two choices: none is made for the user
    expect(apply()).toBeDisabled();
    // Enter in the search box never applies anything
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();

    fireEvent.change(search(), { target: { value: 'wood 3mm' } });
    expect(screen.getByRole('status')).toHaveTextContent('1 result');
    expect(choice('Wood', '3 mm · Cutting')).toBeChecked();
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();

    // down from the search box to the chosen row
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    expect(choice('Wood', '3 mm · Cutting')).toHaveFocus();

    fireEvent.change(search(), { target: { value: '' } });
    expect(choiceNames('Wood')).toEqual(['3 mm · Cutting', '5 mm · Cutting', 'Engraving']);
    expect(choice('Wood', '3 mm · Cutting')).toBeChecked();
    expect(reviewValues()).toEqual({ power: '45 %', repeat: '1', speed: '5 mm/s' });
  });

  test('a chosen row the search hides cannot be applied until it shows again', () => {
    renderPicker();
    fireEvent.click(choice('Wood', '5 mm · Cutting'));
    fireEvent.change(search(), { target: { value: 'acrylic' } });
    // Friday acrylic and Acrylic 3 mm both match: nothing is chosen for the user
    expect(apply()).toBeDisabled();
    expect(dialog()).toHaveTextContent('Choose a preset to see the settings it applies.');
    fireEvent.change(search(), { target: { value: '' } });
    expect(choice('Wood', '5 mm · Cutting')).toBeChecked();
    expect(apply()).toBeEnabled();
  });

  test('down from the search box reaches the first row that can be chosen', () => {
    renderPicker();
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    expect(choice('My presets', 'Friday acrylic')).toHaveFocus();
    // moving focus chooses nothing
    expect(apply()).toBeDisabled();
  });

  test('M6: no match offers Clear search and, on the default panel, the Material Test Generator', () => {
    renderPicker({ showGenerator: true });
    fireEvent.change(search(), { target: { value: 'wood 4mm' } });
    expect(dialog()).toHaveTextContent('No matches');
    expect(within(dialog()).queryAllByRole('radio')).toHaveLength(0);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Clear search' }));
    expect(search()).toHaveValue('');
    expect(search()).toHaveFocus();
    expect(group('Wood')).toBeInTheDocument();

    fireEvent.change(search(), { target: { value: 'cork' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Material Test Generator' }));
    expect(mockOnClose).toHaveBeenCalledWith('generator');
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
  });

  test('M6: the generator is not offered in the object modal', () => {
    renderPicker({ onStage: mockOnStage, type: 'modal' });
    fireEvent.change(search(), { target: { value: 'cork' } });
    expect(within(dialog()).queryByRole('button', { name: 'Material Test Generator' })).toBeNull();
  });

  test('M5: the diode row gives its own reason for the document and for a layer, and allows no write', () => {
    renderPicker();

    const diodeRow = () => choice('Stainless Steel with Spray', 'Engraving (Diode Laser)');

    expect(diodeRow()).toBeDisabled();
    expect(diodeRow()).toHaveAccessibleDescription('Enable Diode Laser in Document Settings to use this preset.');
    fireEvent.click(diodeRow());
    expect(apply()).toBeDisabled();

    // the add-on turned on, the layer still has diode off: the picker starts again with the new state
    useDocumentStore.setState({ 'enable-diode': true });
    setPanel(' ', { diode: { value: 0 } });
    expect(diodeRow()).toBeDisabled();
    expect(diodeRow()).toHaveAccessibleDescription('Turn on Diode Laser for each selected layer to use this preset.');

    mockLayers.Outline.setAttribute('data-diode', '1');
    setPanel(' ', { diode: { value: 1 } });
    expect(diodeRow()).not.toBeDisabled();
    fireEvent.click(diodeRow());
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).toHaveBeenCalledWith(['Outline'], beamoList[5]);
  });

  test('M3: a preset of My presets is reviewed under its own name and source', () => {
    renderPicker();
    fireEvent.click(choice('My presets', 'Friday acrylic'));
    expect(preview()).toHaveTextContent('Friday acrylicMy presets');
    expect(reviewValues()).toEqual({ power: '30 %', repeat: '2', speed: '10 mm/s' });
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).toHaveBeenCalledWith(['Outline'], beamoList[6]);
  });

  test('M3: overlapping custom names cannot be chosen', () => {
    mockList.current = [...beamoList, { name: 'Friday acrylic', power: 80, speed: 3 }];
    renderPicker();

    const rows = within(group('My presets')).getAllByRole('radio', { name: 'Friday acrylic' });

    expect(rows).toHaveLength(2);
    expect(rows[0]).toBeDisabled();
    expect(rows[0]).toHaveAccessibleDescription('Preset names overlap. Open Manage Parameters.');
    fireEvent.click(rows[0]);
    expect(apply()).toBeDisabled();
  });

  test('presets outside the first reviewed set are listed under their material too', () => {
    renderPicker();
    // steel_engraving_spray_engraving, labelled "Stainless Steel with Spray - Engraving" in the preset list
    expect(choiceNames('Stainless Steel with Spray')).toEqual(['Engraving', 'Engraving (Diode Laser)']);
    fireEvent.click(choice('Stainless Steel with Spray', 'Engraving'));
    expect(reviewValues()).toEqual({ power: '50 %', repeat: '1', speed: '80 mm/s' });
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).toHaveBeenCalledWith(['Outline'], beamoList[4]);
  });

  test('M5: per-layer dpi values are listed by layer', () => {
    useDocumentStore.setState({ workarea: 'fhx2rf' });
    mockLayers.Name.setAttribute('data-dpi', 'high');
    act(() => useLayerStore.setState({ selectedLayers: ['Outline', 'Name'] }));
    mockList.current = [
      builtin('wood_engraving', 'Wood - Engraving', {
        dpiOverrides: { detailed: { power: 7 }, high: { power: 14 }, ultra: { power: 4 } },
        power: 30,
        speed: 600,
      }),
    ];
    renderPicker();
    fireEvent.click(choice('Wood', 'Engraving'));
    expect(reviewValues()).toEqual({ power: 'Varies by layerOutline30 %Name14 %', repeat: '1', speed: '600 mm/s' });
  });

  test('a change of the layers under the open picker starts again with a message', () => {
    renderPicker();
    fireEvent.click(choice('Wood', '3 mm · Cutting'));
    mockLayers.Outline.setAttribute('data-dpi', 'high');
    setPanel(' ', { dpi: { value: 'high' } });
    expect(dialog()).toHaveTextContent('Layer settings changed. Choose again.');
    expect(choice('Wood', '3 mm · Cutting')).not.toBeChecked();
    expect(apply()).toBeDisabled();
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
    // choosing again clears the message
    fireEvent.click(choice('Wood', '3 mm · Cutting'));
    expect(dialog()).not.toHaveTextContent('Layer settings changed. Choose again.');
  });

  test('Apply checks the live layers first and never writes to what was not reviewed', () => {
    renderPicker();
    fireEvent.click(choice('Wood', '3 mm · Cutting'));
    // changed without the panel noticing yet
    mockLayers.Outline.setAttribute('data-module', String(LayerModule.LASER_20W_DIODE));
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
    expect(dialog()).toHaveTextContent('Layer settings changed. Choose again.');
  });

  test('closes when the target layer is gone', () => {
    renderPicker();
    fireEvent.click(choice('Wood', '3 mm · Cutting'));
    delete mockLayers.Outline;
    fireEvent.click(apply());
    expect(mockOnClose).toHaveBeenCalledWith('target_missing');
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
  });

  test('a failed write starts again with a message', () => {
    mockApplyMaterialPreset.mockReturnValue('failed');
    renderPicker();
    fireEvent.click(choice('Wood', '3 mm · Cutting'));
    fireEvent.click(apply());
    expect(mockOnClose).not.toHaveBeenCalled();
    expect(dialog()).toHaveTextContent('Couldn’t apply these settings. Choose again.');
  });

  test('M4: in the object modal the choice is staged in the parent form', () => {
    renderPicker({ onStage: mockOnStage, type: 'modal' });
    fireEvent.click(choice('Wood', '3 mm · Cutting'));
    expect(apply()).toHaveTextContent('Use these settings');
    fireEvent.click(apply());
    expect(mockOnStage).toHaveBeenCalledWith('wood_3mm_cutting');
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
    expect(mockOnClose).toHaveBeenCalledWith('applied');
  });

  test('M4: inch mode shows the curated fraction with the exact size and in/s', () => {
    useStorageStore.getState().set('default-units', 'inches');
    renderPicker();
    fireEvent.click(choice('Wood', '1/8″ (3 mm) · Cutting'));
    expect(reviewValues().speed).toBe('0.2 in/s');
  });
});

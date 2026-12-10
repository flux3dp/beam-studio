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
  builtin('steel_engraving_spray_engraving', 'Metal - Engraving', { power: 50, speed: 80 }),
  builtin('stainless_steel_bw_engraving_diode', 'Metal - Engraving (Diode Laser)', { power: 100, speed: 10 }),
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
const row = (name: RegExp | string) => within(dialog()).getByRole('button', { name });
const apply = () => within(dialog()).getByRole('button', { name: /^Apply to|^Use these settings/ });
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

  test('M1: choose Wood, then 3 mm · Cutting, review the beamo values and apply to that layer only', () => {
    renderPicker();
    expect(dialog()).toHaveTextContent('Choose material');
    expect(dialog()).toHaveTextContent('beamo · Outline');
    expect(screen.getByRole('textbox', { name: 'Search materials and presets' })).toHaveFocus();
    // My presets above Materials, one row per material
    expect(
      within(dialog())
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual(['My presets', 'Materials']);
    expect(
      within(screen.getByRole('region', { name: 'Materials' }))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Wood', 'Acrylic', 'Metal']);

    fireEvent.click(row('Wood'));
    expect(dialog()).toHaveTextContent('Thickness and process');

    const radios = within(dialog()).getAllByRole('radio');

    expect(radios.map((r) => r.closest('label')!.textContent)).toEqual([
      '3 mm · Cutting',
      '5 mm · Cutting',
      'Thickness unspecified · Engraving',
    ]);
    // several choices and none is the layer's: nothing is chosen for the user
    expect(radios.some((r) => (r as HTMLInputElement).checked)).toBe(false);
    expect(apply()).toBeDisabled();
    expect(dialog()).toHaveTextContent('Thickness missing? Only published thicknesses are listed.');

    fireEvent.click(radios[0]);
    expect(reviewValues()).toEqual({ power: '45 %', repeat: '1', speed: '5 mm/s' });
    expect(apply()).toHaveTextContent('Apply to layer');
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).toHaveBeenCalledTimes(1);
    expect(mockApplyMaterialPreset).toHaveBeenCalledWith(['Outline'], beamoList[0]);
    expect(mockOnClose).toHaveBeenCalledWith('applied');
  });

  test('M1: Wood engraving has no thickness to invent or type', () => {
    renderPicker();
    fireEvent.click(row('Wood'));
    fireEvent.click(within(dialog()).getByRole('radio', { name: 'Thickness unspecified · Engraving' }));
    expect(reviewValues()).toEqual({ power: '25 %', repeat: '1', speed: '150 mm/s' });
    expect(within(dialog()).queryByRole('spinbutton')).toBeNull();
  });

  test('Cancel, Close and Escape write nothing', () => {
    renderPicker();
    fireEvent.click(row('Wood'));
    fireEvent.click(within(dialog()).getAllByRole('radio')[0]);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(mockOnClose).toHaveBeenLastCalledWith('cancelled');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Close' }));
    expect(mockOnClose).toHaveBeenLastCalledWith('cancelled');
    fireEvent.keyDown(dialog(), { key: 'Escape', keyCode: 27 });
    expect(mockOnClose).toHaveBeenCalledTimes(3);
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
  });

  test('preselects the layer’s current recipe, or the only one', () => {
    setPanel('wood_5mm_cutting');
    renderPicker();
    fireEvent.click(row('Wood'));
    expect(within(dialog()).getByRole('radio', { name: '5 mm · Cutting' })).toBeChecked();
    expect(within(dialog()).getByRole('radio', { name: '5 mm · Cutting' })).toHaveFocus();
    expect(reviewValues()).toEqual({ power: '55 %', repeat: '2', speed: '4 mm/s' });
  });

  test('M2: one Apply for every selected layer', () => {
    act(() => useLayerStore.setState({ selectedLayers: ['Outline', 'Name'] }));
    renderPicker();
    expect(dialog()).toHaveTextContent('beamo · 2 layers');
    fireEvent.click(row('Wood'));
    fireEvent.click(within(dialog()).getAllByRole('radio')[0]);
    expect(apply()).toHaveTextContent('Apply to 2 layers');
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).toHaveBeenCalledWith(['Outline', 'Name'], beamoList[0]);
  });

  test('M4: a thickness in the search narrows the choices; Back keeps the query and returns focus', () => {
    renderPicker();

    const search = screen.getByRole('textbox', { name: 'Search materials and presets' });

    fireEvent.change(search, { target: { value: '3 mm' } });
    expect(screen.getByRole('status')).toHaveTextContent('2 results');
    // Enter in the search box never applies anything
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();

    fireEvent.click(row('Wood'));
    expect(
      within(dialog())
        .getAllByRole('radio')
        .map((r) => r.closest('label')!.textContent),
    ).toEqual(['3 mm · Cutting']);
    // the only choice is highlighted, and still waits for Apply
    expect(within(dialog()).getByRole('radio')).toBeChecked();
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('textbox', { name: 'Search materials and presets' })).toHaveValue('3 mm');
    expect(row('Wood')).toHaveFocus();
  });

  test('M6: no match offers Clear search and, on the default panel, the Material Test Generator', () => {
    renderPicker({ showGenerator: true });
    fireEvent.change(screen.getByRole('textbox', { name: 'Search materials and presets' }), {
      target: { value: 'wood 4mm' },
    });
    expect(dialog()).toHaveTextContent('No matches');
    fireEvent.click(row('Clear search'));
    expect(screen.getByRole('textbox', { name: 'Search materials and presets' })).toHaveValue('');
    expect(row('Wood')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search materials and presets' }), {
      target: { value: 'cork' },
    });
    fireEvent.click(row('Material Test Generator'));
    expect(mockOnClose).toHaveBeenCalledWith('generator');
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
  });

  test('M6: the generator is not offered in the object modal', () => {
    renderPicker({ onStage: mockOnStage, type: 'modal' });
    fireEvent.change(screen.getByRole('textbox', { name: 'Search materials and presets' }), {
      target: { value: 'cork' },
    });
    expect(within(dialog()).queryByRole('button', { name: 'Material Test Generator' })).toBeNull();
  });

  test('M5: the diode row gives its own reason for the document and for a layer, and allows no write', () => {
    renderPicker();
    fireEvent.click(row('Metal'));

    const radio = () => within(dialog()).getByRole('radio');

    expect(radio()).toBeDisabled();
    expect(dialog()).toHaveTextContent('Enable Diode Laser in Document Settings to use this preset.');
    expect(apply()).toBeDisabled();

    // the add-on turned on, the layer still has diode off: the picker starts again with the new state
    useDocumentStore.setState({ 'enable-diode': true });
    setPanel(' ', { diode: { value: 0 } });
    fireEvent.click(row('Metal'));
    expect(radio()).toBeDisabled();
    expect(dialog()).toHaveTextContent('Turn on Diode Laser for each selected layer to use this preset.');

    mockLayers.Outline.setAttribute('data-diode', '1');
    setPanel(' ', { diode: { value: 1 } });
    fireEvent.click(row('Metal'));
    expect(radio()).not.toBeDisabled();
    expect(radio()).toBeChecked();
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).toHaveBeenCalledWith(['Outline'], beamoList[5]);
  });

  test('M3: My presets open a named review of the custom preset', () => {
    renderPicker();
    fireEvent.click(row('Friday acrylic'));
    expect(dialog()).toHaveTextContent('Friday acrylic');
    expect(dialog()).toHaveTextContent('My presets');
    expect(reviewValues()).toEqual({ power: '30 %', repeat: '2', speed: '10 mm/s' });
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).toHaveBeenCalledWith(['Outline'], beamoList[6]);
  });

  test('M3: overlapping custom names cannot be chosen', () => {
    mockList.current = [...beamoList, { name: 'Friday acrylic', power: 80, speed: 3 }];
    renderPicker();

    const rows = within(dialog()).getAllByRole('button', { name: 'Friday acrylic' });

    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute('aria-disabled', 'true');
    expect(rows[0]).toHaveAccessibleDescription('Preset names overlap. Open Manage Parameters.');
    fireEvent.click(rows[0]);
    expect(dialog()).toHaveTextContent('Choose material');
  });

  test('the Preset list keeps every visible preset, unclassified ones included', () => {
    renderPicker();
    fireEvent.click(row('Preset list'));
    expect(dialog()).toHaveTextContent('Preset list');
    fireEvent.change(screen.getByRole('textbox', { name: 'Search materials and presets' }), {
      target: { value: 'metal' },
    });
    fireEvent.click(row('Metal - Engraving'));
    expect(reviewValues()).toEqual({ power: '50 %', repeat: '1', speed: '80 mm/s' });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Back' }));
    expect(row('Metal - Engraving')).toHaveFocus();
    fireEvent.click(row('Metal - Engraving'));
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
    fireEvent.click(row('Wood'));
    expect(reviewValues()).toEqual({ power: 'Varies by layerOutline30 %Name14 %', repeat: '1', speed: '600 mm/s' });
  });

  test('a change of the layers under the open picker starts again with a message', () => {
    renderPicker();
    fireEvent.click(row('Wood'));
    fireEvent.click(within(dialog()).getAllByRole('radio')[0]);
    mockLayers.Outline.setAttribute('data-dpi', 'high');
    setPanel(' ', { dpi: { value: 'high' } });
    expect(dialog()).toHaveTextContent('Choose material');
    expect(dialog()).toHaveTextContent('Layer settings changed. Choose again.');
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
  });

  test('Apply checks the live layers first and never writes to what was not reviewed', () => {
    renderPicker();
    fireEvent.click(row('Wood'));
    fireEvent.click(within(dialog()).getAllByRole('radio')[0]);
    // changed without the panel noticing yet
    mockLayers.Outline.setAttribute('data-module', String(LayerModule.LASER_20W_DIODE));
    fireEvent.click(apply());
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
    expect(dialog()).toHaveTextContent('Layer settings changed. Choose again.');
  });

  test('closes when the target layer is gone', () => {
    renderPicker();
    fireEvent.click(row('Wood'));
    fireEvent.click(within(dialog()).getAllByRole('radio')[0]);
    delete mockLayers.Outline;
    fireEvent.click(apply());
    expect(mockOnClose).toHaveBeenCalledWith('target_missing');
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
  });

  test('a failed write starts again with a message', () => {
    mockApplyMaterialPreset.mockReturnValue('failed');
    renderPicker();
    fireEvent.click(row('Wood'));
    fireEvent.click(within(dialog()).getAllByRole('radio')[0]);
    fireEvent.click(apply());
    expect(mockOnClose).not.toHaveBeenCalled();
    expect(dialog()).toHaveTextContent('Couldn’t apply these settings. Choose again.');
  });

  test('M4: in the object modal the choice is staged in the parent form', () => {
    renderPicker({ onStage: mockOnStage, type: 'modal' });
    fireEvent.click(row('Wood'));
    fireEvent.click(within(dialog()).getAllByRole('radio')[0]);
    expect(apply()).toHaveTextContent('Use these settings');
    fireEvent.click(apply());
    expect(mockOnStage).toHaveBeenCalledWith('wood_3mm_cutting');
    expect(mockApplyMaterialPreset).not.toHaveBeenCalled();
    expect(mockOnClose).toHaveBeenCalledWith('applied');
  });

  test('M4: inch mode shows the curated fraction with the exact size and in/s', () => {
    useStorageStore.getState().set('default-units', 'inches');
    renderPicker();
    fireEvent.click(row('Wood'));
    fireEvent.click(within(dialog()).getByRole('radio', { name: '1/8″ (3 mm) · Cutting' }));
    expect(reviewValues().speed).toBe('0.2 in/s');
  });
});

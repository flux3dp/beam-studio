import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { create } from 'zustand';

import { setStorage } from '@mocks/@core/app/stores/storageStore';
import { queryRequired } from '@mocks/queryRequired';

const getFontOfPostscriptName = jest.fn();

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  fontNameMap: new Map(Object.entries({ 'Apple LiSung': '蘋果儷細宋', Arial: 'Arial', Courier: 'Courier' })),
  getFontOfPostscriptName: (...args) => getFontOfPostscriptName(...args),
  requestAvailableFontFamilies: () => ['Arial', 'Courier', 'Apple LiSung'],
  requestFontsOfTheFontFamily: (family) => {
    const fonts = {
      'Apple LiSung': [
        {
          family: 'Apple LiSung',
          postscriptName: 'LiSungLight',
          style: 'Light',
        },
      ],
      Arial: [
        {
          family: 'Arial',
          postscriptName: 'ArialMT',
          style: 'Regular',
        },
        {
          family: 'Arial',
          postscriptName: 'Arial-BoldMT',
          style: 'Bold',
        },
        {
          family: 'Arial',
          postscriptName: 'Arial-BoldItalicMT',
          style: 'Bold Italic',
        },
        {
          family: 'Arial',
          postscriptName: 'Arial-ItalicMT',
          style: 'Italic',
        },
      ],
      Courier: [
        {
          family: 'Courier',
          postscriptName: 'Regular',
          style: 'Regular',
        },
        {
          family: 'Courier',
          postscriptName: 'Courier-Bold',
          style: 'Bold',
        },
        {
          family: 'Courier',
          postscriptName: 'Courier-BoldOblique',
          style: 'Bold Oblique',
        },
        {
          family: 'Courier',
          postscriptName: 'Courier-Oblique',
          style: 'Oblique',
        },
      ],
    };

    return fonts[family];
  },
}));

const mockGetConfig = jest.fn();
const mockGetPreference = jest.fn();
const mockSetPreference = jest.fn();
const mockSetConfig = jest.fn();

const useSettingStore = create<{
  configChanges: Record<string, unknown>;
  getConfig: typeof mockGetConfig;
  getPreference: typeof mockGetPreference;
  setConfig: (key: string, value: unknown) => void;
  setPreference: typeof mockSetPreference;
}>((set, get) => ({
  configChanges: {},
  getConfig: mockGetConfig,
  getPreference: mockGetPreference,
  setConfig: (key, value) => {
    mockSetConfig(key, value);
    set({ configChanges: { ...get().configChanges, [key]: value } });
  },
  setPreference: mockSetPreference,
}));

jest.mock('@core/app/components/settings/shared/hooks/useSettingStore', () => ({
  useSettingStore,
}));

jest.mock('@core/app/components/settings/shared/components/SettingSelect');
jest.mock('@core/app/components/settings/shared/components/SettingFormItem');
jest.mock('@core/app/components/settings/shared/components/SettingSwitch');

jest.mock('@core/helpers/api/swiftray-client', () => ({ hasSwiftray: true }));

jest.mock('@core/helpers/locale-helper', () => ({ isTwOrHk: true }));

import Editor from '.';

describe('settings/Editor', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setStorage('default-font', { family: 'Arial', postscriptName: 'ArialMT', style: 'Regular' });

    mockGetPreference.mockImplementation((key) => {
      if (['guide_x0', 'guide_y0'].includes(key)) return 0;

      if (key === 'show_guides') return true;

      if (key === 'model') return 'fbb1b';

      if (key === 'path-engine') return 'swiftray';

      if (key === 'task-thumbnail-scope') return 'content';

      return false;
    });
  });

  afterEach(() => {
    jest.resetAllMocks();
    // Reset store state between tests
    useSettingStore.setState({ configChanges: {} });
  });

  test('initially no warning', async () => {
    const { container } = render(
      <Editor
        unitInputProps={{
          isInch: false,
          precision: 2,
          step: 1,
          unit: 'mm',
        }}
      />,
    );

    expect(mockGetPreference.mock.calls.map(([key]) => key)).toEqual([
      'model',
      'model-annotation',
      'model',
      'show_guides',
      'standard_toolbar',
      'guide_x0',
      'guide_y0',
      'arrange_buttons',
      'layer_color_bar',
      'auto-switch-tab',
      'continuous_drawing',
      'enable-custom-backlash',
      'enable-uv-print-file',
      'print-advanced-mode',
      'use-real-boundary',
      'task-thumbnail-scope',
      'font-substitute',
      'font-convert',
      'symbol-layer-conflict',
      'symbol-name-conflict',
      'symbol-move-layer',
      'path-engine',
      'image_downsampling',
      'anti-aliasing',
      'simplify_clipper_path',
      'use_ga_reorder',
      'svg-preprocessing',
    ]);
    expect(container).toMatchSnapshot();

    const input = (id: string) => queryRequired<HTMLInputElement>(container, '#' + id);

    // Default units select
    fireEvent.change(input('set-default-units'), { target: { value: 'inches' } });
    expect(mockSetConfig).toHaveBeenCalledTimes(1);
    expect(mockSetConfig).toHaveBeenNthCalledWith(1, 'default-units', 'inches');
    mockSetConfig.mockClear();

    // Model select Promark Safe
    fireEvent.change(input('set-default-model'), { target: { value: 'fpm1_safe' } });
    expect(mockSetPreference).toHaveBeenCalledTimes(2);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'model', 'fpm1');
    expect(mockSetPreference).toHaveBeenNthCalledWith(2, 'model-annotation', { fpm1: { safe: true } });
    mockSetPreference.mockClear();

    // Model select
    fireEvent.change(input('set-default-model'), { target: { value: 'fbm1' } });
    expect(mockSetPreference).toHaveBeenCalledTimes(2);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'model', 'fbm1');
    expect(mockSetPreference.mock.calls[1]).toStrictEqual(['model-annotation', {}]);
    mockSetPreference.mockClear();

    // Font family select - should use setConfig for deferred update
    fireEvent.change(input('set-default-font-family'), { target: { value: 'Apple LiSung' } });
    expect(mockSetConfig).toHaveBeenCalledTimes(1);
    expect(mockSetConfig).toHaveBeenNthCalledWith(1, 'default-font', {
      family: 'Apple LiSung',
      postscriptName: 'LiSungLight',
      style: 'Light',
    });
    expect(container).toMatchSnapshot();
    mockSetConfig.mockClear();

    fireEvent.change(input('set-default-font-family'), { target: { value: 'Courier' } });
    expect(mockSetConfig).toHaveBeenCalledTimes(1);
    expect(mockSetConfig).toHaveBeenNthCalledWith(1, 'default-font', {
      family: 'Courier',
      postscriptName: 'Regular',
      style: 'Regular',
    });
    expect(container).toMatchSnapshot();
    mockSetConfig.mockClear();

    // Font style select - should use setConfig for deferred update
    getFontOfPostscriptName.mockReturnValue({
      family: 'Courier',
      postscriptName: 'Courier-Bold',
      style: 'Bold',
    });
    fireEvent.change(input('set-default-font-style'), { target: { value: 'Courier-Bold' } });
    expect(mockSetConfig).toHaveBeenCalledTimes(1);
    expect(mockSetConfig).toHaveBeenNthCalledWith(1, 'default-font', {
      family: 'Courier',
      postscriptName: 'Courier-Bold',
      style: 'Bold',
    });
    expect(container).toMatchSnapshot();
    mockSetConfig.mockClear();

    // Font convert select
    fireEvent.change(input('font-convert'), { target: { value: '2.0' } });
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'font-convert', '2.0');
    mockSetPreference.mockClear();

    // Symbol prompt selects
    fireEvent.change(input('set-symbol-layer-conflict'), { target: { value: 'symbol' } });
    fireEvent.change(input('set-symbol-name-conflict'), { target: { value: 'keep' } });
    fireEvent.change(input('set-symbol-move-layer'), { target: { value: 'stay' } });
    expect(mockSetPreference).toHaveBeenCalledTimes(3);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'symbol-layer-conflict', 'symbol');
    expect(mockSetPreference).toHaveBeenNthCalledWith(2, 'symbol-name-conflict', 'keep');
    expect(mockSetPreference).toHaveBeenNthCalledWith(3, 'symbol-move-layer', 'stay');
    mockSetPreference.mockClear();

    // Image downsampling select
    fireEvent.change(input('set-bitmap-quality'), { target: { value: true } });
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'image_downsampling', true);
    mockSetPreference.mockClear();

    expect(input('arrange-buttons')).toBeDisabled();
    fireEvent.click(input('standard-toolbar'));
    expect(mockSetPreference).toHaveBeenCalledWith('standard_toolbar', true);
    mockSetPreference.mockClear();

    // layer_color_bar: the mocked store answers false, so the switch is off and turns on
    fireEvent.click(input('layer-color-bar-switch'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'layer_color_bar', true);
    mockSetPreference.mockClear();

    // show_guides (starts as true, toggle to false)
    fireEvent.click(input('set-guide'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'show_guides', false);
    mockSetPreference.mockClear();

    // auto-switch-tab
    fireEvent.click(input('auto-switch-tab'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'auto-switch-tab', true);
    mockSetPreference.mockClear();

    // continuous_drawing
    fireEvent.click(input('set-continuous-drawing'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'continuous_drawing', true);
    mockSetPreference.mockClear();

    // enable-custom-backlash
    fireEvent.click(input('set-enable-custom-backlash'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'enable-custom-backlash', true);
    mockSetPreference.mockClear();

    // enable-uv-print-file
    fireEvent.click(input('set-enable-uv-print-file'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'enable-uv-print-file', true);
    mockSetPreference.mockClear();

    // print-advanced-mode
    fireEvent.click(input('print-advanced-mode'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'print-advanced-mode', true);
    mockSetPreference.mockClear();

    // use-real-boundary
    fireEvent.click(input('use-real-boundary'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'use-real-boundary', true);
    mockSetPreference.mockClear();

    fireEvent.change(input('task-thumbnail-scope'), { target: { value: 'workarea' } });
    fireEvent.change(input('task-thumbnail-scope'), { target: { value: 'content' } });
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'task-thumbnail-scope', 'workarea');
    expect(mockSetPreference).toHaveBeenNthCalledWith(2, 'task-thumbnail-scope', 'content');
    mockSetPreference.mockClear();

    // font-substitute
    fireEvent.click(input('font-substitue'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'font-substitute', true);
    mockSetPreference.mockClear();

    // anti-aliasing
    fireEvent.click(input('set-anti-aliasing'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'anti-aliasing', true);
    mockSetPreference.mockClear();

    // simplify_clipper_path
    fireEvent.click(input('set-simplify-clipper-path'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'simplify_clipper_path', true);
    mockSetPreference.mockClear();

    // path-engine (switch, not select - toggles between 'swiftray' and 'fluxghost')
    fireEvent.click(input('path-engine'));
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'path-engine', 'fluxghost');
    mockSetPreference.mockClear();

    const preprocessing = input('svg-preprocessing');

    expect(preprocessing).not.toBeChecked();
    expect(preprocessing.parentElement).toHaveTextContent('Some SVG files may look slightly different after import.');
    fireEvent.click(preprocessing);
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenCalledWith('svg-preprocessing', true);
    mockSetPreference.mockClear();

    // Test XYItem controls (guide axis)
    fireEvent.change(input('set-guide-axis-x'), { target: { value: 1 } });
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'guide_x0', 1);
    mockSetPreference.mockClear();

    fireEvent.change(input('set-guide-axis-y'), { target: { value: 2 } });
    expect(mockSetPreference).toHaveBeenCalledTimes(1);
    expect(mockSetPreference).toHaveBeenNthCalledWith(1, 'guide_y0', 2);
    mockSetPreference.mockClear();
  });

  test('the layer colour bar switch is on until the bar is turned off', () => {
    const defaults = mockGetPreference.getMockImplementation()!;
    const renderEditor = () => render(<Editor unitInputProps={{ isInch: false, precision: 2, step: 1, unit: 'mm' }} />);

    // never stored: the bar is on
    mockGetPreference.mockImplementation((key) => (key === 'layer_color_bar' ? undefined : defaults(key)));

    const unset = renderEditor();
    const control = queryRequired<HTMLInputElement>(unset.container, '#layer-color-bar-switch');

    expect(unset.container).toHaveTextContent('id:layer-color-bar-switchlabel:Layer Color Bar');
    expect(control).toBeChecked();
    fireEvent.click(control);
    expect(mockSetPreference).toHaveBeenCalledWith('layer_color_bar', false);
    unset.unmount();

    mockGetPreference.mockImplementation((key) => (key === 'layer_color_bar' ? false : defaults(key)));
    expect(queryRequired<HTMLInputElement>(renderEditor().container, '#layer-color-bar-switch')).not.toBeChecked();
  });

  test('bitmap quality and text converter options say what they are', () => {
    const { container } = render(<Editor unitInputProps={{ isInch: false, precision: 2, step: 1, unit: 'mm' }} />);

    expect(container).toHaveTextContent(
      'options:[{"label":"Reduced resolution","value":true},{"label":"Standard resolution","value":false}]',
    );
    expect(container).toHaveTextContent(
      'options:[{"label":"1.0 (Legacy)","value":"1.0"},{"label":"2.0 (Default)","value":"2.0"}]',
    );
    expect(container).toHaveTextContent(
      'description:Lower resolution uses less memory to display large images on the canvas.',
    );
    expect(container).toHaveTextContent('description:Reduces the number of anchor points in generated offset paths.');
  });

  test('switching to beamo stages guide coordinates within its work area', () => {
    const original = mockGetPreference.getMockImplementation()!;

    mockGetPreference.mockImplementation((key) => {
      if (key === 'guide_x0') return 599;

      if (key === 'guide_y0') return 380;

      return original(key);
    });

    const { container } = render(<Editor unitInputProps={{}} />);

    fireEvent.change(queryRequired(container, '#set-default-model'), { target: { value: 'fbm1' } });
    expect(mockSetPreference).toHaveBeenCalledWith('guide_x0', 300);
    expect(mockSetPreference).toHaveBeenCalledWith('guide_y0', 210);
  });
});

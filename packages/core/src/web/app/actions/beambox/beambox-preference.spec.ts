const mockGet = jest.fn();
const mockSet = jest.fn();

jest.mock('@core/implementations/storage', () => ({
  get: (...args) => mockGet(...args),
  set: (...args) => mockSet(...args),
}));

mockGet.mockReturnValueOnce({
  abc: '123',
});

import { getOS } from '@core/helpers/getOS';
import beamboxPreference from './beambox-preference';

jest.mock('@core/app/actions/beambox/constant', () => ({
  diode: {
    defaultOffsetX: 10, // mm
    defaultOffsetY: 10, // mm
  },
}));

jest.mock('@core/app/actions/beambox/constant', () => ({
  diode: {
    calibrationPicture: {
      centerX: 159, // mm
      centerY: 96, // mm
      offsetX: 69, // mm
      offsetY: 6, // mm
    },
    defaultOffsetX: 70, // mm
    defaultOffsetY: 7, // mm
    limitX: 50, // mm
    limitY: 10, // mm
    safeDistance: {
      X: 50, // mm
      Y: 15, // mm
    },
  },
  PreviewSpeedLevel: {
    FAST: 2,
    MEDIUM: 1,
    SLOW: 0,
  },
}));

test('test beambox-preference', () => {
  expect(mockGet).toHaveBeenNthCalledWith(1, 'beambox-preference');
  expect(mockSet).toHaveBeenNthCalledWith(1, 'beambox-preference', {
    abc: '123',
    'af-offset': 0,
    'anti-aliasing': true,
    arrange_buttons: true,
    'auto-feeder': false,
    'auto-feeder-scale': 1,
    'auto-switch-tab': true,
    auto_align: true,
    auto_shrink: false,
    borderless: false,
    continuous_drawing: false,
    'contour-engine': 'onnx',
    'customized-dimension': { fpm1: { height: 150, width: 150 } },
    'default-autofocus': false,
    'default-borderless': false,
    'default-diode': false,
    'default-laser-module': 2,
    'diode-one-way-engraving': true,
    diode_offset_x: 70,
    diode_offset_y: 7,
    'enable-4c': false,
    'enable-4c-prespray-area': true,
    'enable-1064': false,
    'enable-custom-backlash': false,
    'enable-custom-preview-height': false,
    'enable-job-origin': false,
    'enable-uv-print-file': false,
    engrave_dpi: 'medium',
    'extend-rotary-workarea': false,
    fast_gradient: true,
    'font-convert': '2.0',
    'font-substitute': true,
    'frame-before-start': false,
    guide_x0: 0,
    guide_y0: 0,
    image_downsampling: true,
    'inner-engraving': false,
    'inner-engraving-base-height': 0,
    'inner-engraving-depth': 50,
    'inner-engraving-diameter': 50,
    'inner-engraving-height': 50,
    'inner-engraving-refractive-index': 1.537,
    'inner-engraving-safety-margin': 4,
    'inner-engraving-shape': 'box',
    'inner-engraving-width': 50,
    'inner-engraving-x': 35,
    'inner-engraving-y': 35,
    'job-origin': 1,
    'keep-preview-result': false,
    low_power: 10,
    'material-region-override': 'auto',
    model: 'fbb1b',
    'model-annotation': {},
    'module-offsets': {
      ado1: {
        '1': [0, 0],
        '2': [0, 0],
        '4': [0, 26.95],
        '5': [0, -13.37],
        '15': [0, 0],
      },
    },
    mouse_input_device: getOS() === 'MacOS' ? 'TOUCHPAD' : 'MOUSE',
    'multipass-compensation': true,
    'one-way-printing': true,
    padding_accel: 5000,
    padding_accel_diode: 4500,
    'pass-through': false,
    'path-engine': 'swiftray',
    prespray_times: 3,
    preview_movement_speed_level: 0,
    'print-advanced-mode': false,
    'promark-safety-door': false,
    'promark-start-button': false,
    'reverse-engraving': false,
    'rotary-chuck-obj-d': 133,
    'rotary-mirror': false,
    'rotary-overlap': 0,
    'rotary-scale': 1,
    'rotary-split': 0.05,
    'rotary-type': 1,
    'rotary-y': null,
    rotary_mode: false,
    'segmented-engraving': true,
    should_remind_calibrate_camera: true,
    show_banners: true,
    show_grids: true,
    show_guides: false,
    show_rulers: false,
    simplify_clipper_path: false,
    skip_prespray: false,
    snap_to_object_center: true,
    'svg-preprocessing': true,
    'swap-4c-ink-order': false,
    'task-thumbnail-scope': 'content',
    'use-material-browser': true,
    'use-real-boundary': false,
    'use-union-boundary': true,
    use_ga_reorder: true,
    use_layer_color: true,
    vector_speed_constraint: true,
    work_manager_max_files: 30,
    workarea: 'fbb1b',
    'workarea-annotation': {},
    zoom_with_window: false,
  });

  mockGet.mockReturnValue({
    mouse_input_device: 'TOUCHPAD',
  });
  expect(beamboxPreference.read('mouse_input_device')).toBe('TOUCHPAD');
  expect(mockGet).toHaveBeenLastCalledWith('beambox-preference');

  mockGet.mockReturnValue({});
  beamboxPreference.write('mouse_input_device', 'MOUSE');
  expect(mockGet).toHaveBeenLastCalledWith('beambox-preference');
  expect(mockSet).toHaveBeenNthCalledWith(2, 'beambox-preference', { mouse_input_device: 'MOUSE' });
});

test('fresh install defaults to V2 ink cartridge', () => {
  mockGet.mockReset().mockReturnValue(undefined);
  mockSet.mockReset();
  jest.isolateModules(() => {
    require('./beambox-preference');
  });
  expect(mockSet).toHaveBeenCalledWith('beambox-preference', expect.objectContaining({ 'swap-4c-ink-order': true }));
});

describe('show_rulers default', () => {
  const originalWidth = window.innerWidth;

  const initPreference = (stored: unknown) => {
    mockGet.mockReset().mockReturnValue(stored);
    mockSet.mockReset();
    jest.isolateModules(() => {
      require('./beambox-preference');
    });

    return mockSet.mock.calls[0][1];
  };

  const setWidth = (width: number) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width, writable: true });
  };

  afterEach(() => {
    setWidth(originalWidth);
    window.FLUX.version = undefined as any;
  });

  test('fresh desktop install shows rulers', () => {
    window.FLUX.version = '2.6.9' as any;
    setWidth(400);
    expect(initPreference(undefined).show_rulers).toBe(true);
  });

  test('fresh web install on a wide screen shows rulers', () => {
    window.FLUX.version = 'web' as any;
    setWidth(800);
    expect(initPreference(undefined).show_rulers).toBe(true);
    setWidth(601);
    expect(initPreference(undefined).show_rulers).toBe(true);
  });

  test('fresh web install on a phone-width screen hides rulers', () => {
    window.FLUX.version = 'web' as any;
    setWidth(600);
    expect(initPreference(undefined).show_rulers).toBe(false);
  });

  test('existing preference keeps its ruler setting', () => {
    window.FLUX.version = '2.6.9' as any;
    setWidth(1200);
    expect(initPreference({ show_rulers: false }).show_rulers).toBe(false);
    expect(initPreference({ show_rulers: true }).show_rulers).toBe(true);
  });

  test('existing preference without the key falls back to hidden rulers', () => {
    window.FLUX.version = '2.6.9' as any;
    setWidth(1200);
    expect(initPreference({ abc: '123' }).show_rulers).toBe(false);
  });
});

describe('profile defaults', () => {
  const previousVersion = window.FLUX.version;
  const stored: Record<string, unknown> = {};
  const start = () => {
    jest.isolateModules(() => require('./beambox-preference'));

    return stored['beambox-preference'] as {
      arrange_buttons: boolean;
      standard_toolbar?: boolean;
      'svg-preprocessing'?: boolean;
      'task-thumbnail-scope': string;
    };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGet.mockImplementation((key: string) => stored[key]);
    mockSet.mockImplementation((key: string, value: unknown) => {
      stored[key] = value;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    window.FLUX.version = previousVersion;
    for (const key of Object.keys(stored)) delete stored[key];
  });

  test('starts new and legacy profiles on content and preserves a saved work area choice', () => {
    expect(start()['task-thumbnail-scope']).toBe('content');

    for (const legacy of [false, true]) {
      stored['beambox-preference'] = { 'crop-task-thumbnail': legacy };
      expect(start()['task-thumbnail-scope']).toBe('content');
      expect(stored['beambox-preference']).not.toHaveProperty('crop-task-thumbnail');
    }

    stored['beambox-preference'] = { 'task-thumbnail-scope': 'workarea' };
    expect(start()['task-thumbnail-scope']).toBe('workarea');
  });

  test('a clean profile opts into the new engine before opening the first document', () => {
    expect(start()['svg-preprocessing']).toBe(true);
    stored['last-installed-version'] = 'web';
    expect(start()['svg-preprocessing']).toBe(true);
  });

  test.each(['web', '2.6.9'])(
    'defaults upgrades to local preprocessing on %s with or without preferences',
    (version) => {
      window.FLUX.version = version as typeof window.FLUX.version;
      stored['last-installed-version'] = 'old';
      expect(start()['svg-preprocessing']).toBe(true);
      stored['beambox-preference'] = { show_rulers: true };
      expect(start()['svg-preprocessing']).toBe(true);
    },
  );

  test('setup can initialize a partial record as a new user', () => {
    stored['beambox-preference'] = { show_rulers: true };
    stored['new-user'] = true;
    expect(start()['svg-preprocessing']).toBe(true);
  });

  test.each([true, false])('preserves an explicit SVG preprocessing choice of %s across setup and updates', (value) => {
    stored['beambox-preference'] = { 'svg-preprocessing': value };
    stored['new-user'] = true;
    expect(start()['svg-preprocessing']).toBe(value);
    delete stored['new-user'];
    stored['last-installed-version'] = 'old';
    expect(start()['svg-preprocessing']).toBe(value);
  });

  test.each([
    ['en-US', undefined, true],
    ['en-US', 'en', true],
    ['en-US', 'fr', false],
    ['en-GB', 'en', false],
    ['fr-FR', undefined, false],
  ])('uses locale %s and language %s at the end of first-run setup', (locale, language, enabled) => {
    jest.spyOn(navigator, 'language', 'get').mockReturnValue(locale);

    // Preferences load before the user has seen the language picker.
    expect(start().standard_toolbar).toBeUndefined();
    stored['active-lang'] = language;
    stored['new-user'] = true;
    stored['printer-is-ready'] = true;
    expect(start()).toMatchObject({ arrange_buttons: true, standard_toolbar: enabled });

    delete stored['new-user'];
    stored['active-lang'] = language === 'fr' ? 'en' : 'fr';
    expect(start().standard_toolbar).toBe(enabled);
  });

  test('an upgrade missing the toolbar key keeps the historical default', () => {
    jest.spyOn(navigator, 'language', 'get').mockReturnValue('en-US');
    stored['printer-is-ready'] = true;
    stored['beambox-preference'] = { arrange_buttons: false };
    expect(start()).toMatchObject({ arrange_buttons: false, standard_toolbar: false });
  });

  test.each([true, false])('keeps an explicit Standard Toolbar choice of %s during setup', (choice) => {
    stored['printer-is-ready'] = true;
    stored['new-user'] = true;
    stored['beambox-preference'] = { arrange_buttons: false, standard_toolbar: choice };
    expect(start()).toMatchObject({ arrange_buttons: false, standard_toolbar: choice });
  });
});

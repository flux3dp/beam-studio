import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { ILang } from '@core/interfaces/ILang';

import { handleExportAlerts } from './handleExportAlerts';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

const mockExecuteFirmwareUpdate = jest.fn();

jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({
  executeFirmwareUpdate: (...args: any[]) => mockExecuteFirmwareUpdate(...args),
}));

jest.mock('@core/app/actions/canvas/curveEngravingModeController', () => ({ hasArea: () => false }));

const mockShowConfirmPromptDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showConfirmPromptDialog: (...args: any[]) => mockShowConfirmPromptDialog(...args),
}));
jest.mock('@core/helpers/addOn', () => ({ getAutoFeeder: () => false }));

const mockIsInnerEngravingActive = jest.fn(() => false);

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));
jest.mock('@core/helpers/api/swiftray-client', () => ({ swiftrayClient: { checkVersion: () => true } }));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbolForAll: jest.fn() }));
// shared __mocks__ stub returns 'configName' for every key; read the two keys this check needs
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (layer: Element, key: string) =>
    key === 'module' ? Number(layer.getAttribute('data-module') || 15) : Number(layer.getAttribute(`data-${key}`) || 0),
}));
jest.mock('@core/helpers/layer/check-cut-layer-fill', () => ({
  hasCutLayerWithFill: () => false,
  showCutLayerFillAlert: jest.fn(),
}));
jest.mock('@core/helpers/layer/layer-helper', () => ({
  getLayerName: (layer: Element) => layer.getAttribute('data-test-name') ?? '',
}));
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({ hasModuleLayer: () => false }));

const mockCountObjectsOutsideWorkarea = jest.fn(() => 0);

jest.mock('./checkObjectsOutsideWorkarea', () => ({
  countObjectsOutsideWorkarea: () => mockCountObjectsOutsideWorkarea(),
}));
// never reached (inner engraving is off for these models); importing it drags undoManager → camera.ts → p-queue ESM
jest.mock('./checkInnerEngravingObjects', () => ({
  checkInnerEngravingObjects: jest.fn(),
  hasInnerEngravingObjectWarnings: () => false,
}));

const mockShowPromarkSettings = jest.fn();

jest.mock('@core/app/components/dialogs/promark/PromarkSettings', () => ({
  showPromarkSettings: (...args: any[]) => mockShowPromarkSettings(...args),
}));

jest.mock('@core/app/components/dialogs/promark/useLensProfiles', () => ({
  describeLensProfileKey: ({ workarea }: { workarea: number }) => `${workarea} mm`,
}));

const mockGetDocumentLensProfile = jest.fn();

jest.mock('@core/helpers/device/promark/lens-profiles', () => ({
  getDocumentLensProfile: (...args: any[]) => mockGetDocumentLensProfile(...args),
}));

jest.mock('@core/helpers/device/promark/promark-data-store', () => ({
  get: () => ({ laserType: 1, watt: 20 }),
}));

const mockShowVectorSpeedConstraintSetting = jest.fn();

jest.mock('@core/app/components/settings/modal/SettingsModal', () => ({
  showVectorSpeedConstraintSetting: (...args: any[]) => mockShowVectorSpeedConstraintSetting(...args),
}));

const mockRead = jest.fn();
const mockWrite = jest.fn();

jest.mock('@core/helpers/api/alert-config', () => ({
  read: (...args: any[]) => mockRead(...args),
  write: (...args: any[]) => mockWrite(...args),
}));

const lang = {
  beambox: { popup: {} },
  topbar: { alerts: { laser_frequency_unavailable: 'laser_frequency_unavailable' } },
} as unknown as ILang;

const setLayer = (attrs: Record<string, string>) => {
  // innerHTML would lowercase data-laserFrequency, the app writes it with setAttribute
  document.body.innerHTML = '<svg id="svgcontent"><g class="layer"></g></svg>';

  const layer = document.querySelector('g.layer')!;

  Object.entries(attrs).forEach(([key, value]) => layer.setAttribute(key, value));
};

const laserFrequencyAlerts = () =>
  mockPopUp.mock.calls.filter(([args]) => args.message === 'laser_frequency_unavailable');

describe('test handleExportAlerts laser frequency', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // every "don't show again" alert is skipped, so only the frequency alert can show
    mockRead.mockReturnValue(true);
  });

  it('should block and offer firmware update on old firmware', async () => {
    setLayer({ 'data-laserFrequency': '72' });
    mockPopUp.mockImplementation(({ onConfirm }) => onConfirm());

    const device = { model: 'fbm2', version: '6.5.2' } as IDeviceInfo;

    expect(await handleExportAlerts(device, lang)).toBe(false);
    expect(laserFrequencyAlerts()).toHaveLength(1);
    expect(mockExecuteFirmwareUpdate).toHaveBeenCalledWith(device);
  });

  it.each([
    ['firmware meets requirement', 'fbm2', '6.5.3', { 'data-laserFrequency': '72' }],
    ['unsupported device model', 'ado1', '5.3.9', { 'data-laserFrequency': '72' }],
    ['layer off', 'fbm2', '6.5.2', { 'data-laserFrequency': '0' }],
    ['non-CO2 module', 'fbm2', '6.5.2', { 'data-laserFrequency': '72', 'data-module': '4' }],
    ['hidden layer', 'fbm2', '6.5.2', { 'data-laserFrequency': '72', display: 'none' }],
  ])('should not alert for %s', async (_, model, version, attrs) => {
    setLayer(attrs);

    await handleExportAlerts({ model, version } as IDeviceInfo, lang);
    expect(laserFrequencyAlerts()).toHaveLength(0);
  });
});

const promark = { model: 'fpm1', serial: 'serial', version: '5.0.0' } as IDeviceInfo;
const key = { innerEngraving: false, workarea: 110 };

describe('test handleExportAlerts lens profile warning', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
    mockRead.mockReturnValue(false);
    mockGetDocumentLensProfile.mockReturnValue({ key, source: 'fallback' });
  });

  test('warns when the document lens has only factory values', async () => {
    mockPopUp.mockImplementation(({ callbacks }) => callbacks[1]());

    expect(await handleExportAlerts(promark, i18n.lang)).toBe(true);
    expect(mockGetDocumentLensProfile).toHaveBeenCalledWith('serial');
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp.mock.lastCall[0]).toMatchObject({
      buttonLabels: ['Go to Settings', 'Skip'],
      caption: 'Distortion Parameters Not Set',
      message:
        'No distortion parameters have been saved for 110 mm. The job will use factory values, so the result may be distorted.',
    });
    expect(mockWrite).not.toHaveBeenCalled();
  });

  test('Go to Settings cancels the job and opens the settings', async () => {
    mockPopUp.mockImplementation(({ callbacks }) => callbacks[0]());

    expect(await handleExportAlerts(promark, i18n.lang)).toBe(false);
    expect(mockShowPromarkSettings).toHaveBeenCalledWith(promark);
  });

  test('closing the warning cancels the job without opening the settings', async () => {
    mockPopUp.mockImplementation(({ onClose }) => onClose());

    expect(await handleExportAlerts(promark, i18n.lang)).toBe(false);
    expect(mockShowPromarkSettings).not.toHaveBeenCalled();
  });

  test('"Don\'t show again" with Skip stops the warning', async () => {
    mockPopUp.mockImplementation(({ checkbox }) => checkbox.callbacks[1]());

    expect(await handleExportAlerts(promark, i18n.lang)).toBe(true);
    expect(mockWrite).toHaveBeenCalledWith('skip-lens-not-calibrated-warning', true);

    mockRead.mockImplementation((alertKey) => alertKey === 'skip-lens-not-calibrated-warning');
    mockPopUp.mockClear();
    expect(await handleExportAlerts(promark, i18n.lang)).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test.each(['exact', 'default', 'legacy'])('no warning when the lens is %s', async (source) => {
    mockGetDocumentLensProfile.mockReturnValue({ key, source });

    expect(await handleExportAlerts(promark, i18n.lang)).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test('other machines are not checked', async () => {
    await handleExportAlerts({ model: 'fbm1', serial: 'serial', version: '5.0.0' } as IDeviceInfo, i18n.lang);
    expect(mockGetDocumentLensProfile).not.toHaveBeenCalled();
  });
});

describe('test handleExportAlerts vector speed limit warning', () => {
  const beamo = { model: 'fbm1', serial: 'serial', version: '5.0.0' } as IDeviceInfo;
  const speedAlerts = () => mockPopUp.mock.calls.filter(([args]) => /capped|constrained/.test(String(args.message)));

  // what Alert does with a button press: with the checkbox checked and per-button checkbox
  // callbacks, the checkbox callback of that button runs instead of the button's own
  const press = (index: number, checked = false) =>
    mockPopUp.mockImplementation((args) => {
      if (!/constrained/.test(String(args.message))) return;

      if (checked && Array.isArray(args.checkbox.callbacks) && args.checkbox.callbacks.length > index) {
        args.checkbox.callbacks[index]();
      } else {
        args.callbacks[index]();
      }
    });

  beforeEach(() => {
    jest.clearAllMocks();
    mockPopUp.mockReset();
    document.body.innerHTML =
      '<svg id="svgcontent"><g class="layer" data-speed="100"><rect fill="none"></rect></g></svg>';
    // only the vector speed warning is not suppressed
    mockRead.mockImplementation((alertKey) => alertKey !== 'skip_path_speed_constraint_warning');
  });

  test('offers Open Preferences left of OK and says it stops the export', async () => {
    press(1);
    await handleExportAlerts(beamo, i18n.lang);

    const [args] = mockPopUp.mock.calls.find(([a]) => /constrained/.test(String(a.message)));

    expect(args.buttonLabels).toEqual(['Open Preferences', 'OK']);
    expect(args.primaryButtonIndex).toBe(1);
    expect(args.footerLayout).toBe('stack-below-600');
    expect(args.message).toMatch(/\nOpening Preferences stops this export\.$/);
    expect(speedAlerts()).toHaveLength(1);
  });

  test.each([false, true])(
    'Open Preferences ends the export and opens the setting (checkbox checked: %s)',
    async (checked) => {
      press(0, checked);

      expect(await handleExportAlerts(beamo, i18n.lang)).toBe(false);
      expect(mockShowVectorSpeedConstraintSetting).toHaveBeenCalledTimes(1);
      // the warning is not suppressed by this choice
      expect(mockWrite).not.toHaveBeenCalled();
    },
  );

  test('OK continues the export as before', async () => {
    press(1);

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(true);
    expect(mockShowVectorSpeedConstraintSetting).not.toHaveBeenCalled();
    expect(mockWrite).not.toHaveBeenCalled();
  });

  test('OK with "Don\'t show again" continues and suppresses the next warning', async () => {
    press(1, true);

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(true);
    expect(mockWrite).toHaveBeenCalledWith('skip_path_speed_constraint_warning', true);
    expect(mockShowVectorSpeedConstraintSetting).not.toHaveBeenCalled();
  });

  test('Esc continues the export as before', async () => {
    mockPopUp.mockImplementation((args) => args.onClose?.());

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(true);
    expect(speedAlerts()).toHaveLength(1);
    expect(mockShowVectorSpeedConstraintSetting).not.toHaveBeenCalled();
    expect(mockWrite).not.toHaveBeenCalled();
  });

  test('a suppressed warning does not show', async () => {
    mockRead.mockReturnValue(true);

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });
});

describe('test handleExportAlerts high power confirmation', () => {
  const beamo = { model: 'fbm1', serial: 'serial', version: '5.0.0' } as IDeviceInfo;

  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = `<svg id="svgcontent">
      <g class="layer" data-strength="70" data-test-name="At 70"></g>
      <g class="layer" data-strength="70.1" data-test-name="Fine"></g>
      <g class="layer" data-strength="90" data-test-name="Hidden" display="none"></g>
      <g class="layer" data-diode="1" data-strength="90" data-test-name="Diode"></g>
      <g class="layer" data-strength="85" data-test-name="Cut"></g>
      <g class="layer" data-strength="75" data-test-name=""></g>
      <g class="layer" data-strength="80" data-test-name="Cut"></g>
    </svg>`;
    // only the high power confirmation is not suppressed
    mockRead.mockImplementation((alertKey) => alertKey !== 'skip-high-power-confirm');
    mockShowConfirmPromptDialog.mockResolvedValue(true);
  });

  test('lists every visible non-diode layer above 70% in layer order', async () => {
    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(true);
    expect(mockShowConfirmPromptDialog).toHaveBeenCalledTimes(1);
    expect(mockShowConfirmPromptDialog).toHaveBeenCalledWith({
      alertConfigKey: 'skip-high-power-confirm',
      caption: 'Power Too High',
      confirmValue: 'NOTED',
      listItems: ['Fine — 70.1%', 'Cut — 85%', 'Untitled — 75%', 'Cut — 80%'],
      listTitle: 'Layers above 70% power',
      message: i18n.lang.topbar.alerts.power_too_high_msg,
    });
  });

  test('cancelling the confirmation ends the export', async () => {
    mockShowConfirmPromptDialog.mockResolvedValue(false);

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(false);
  });

  test('no confirmation without a layer above 70%', async () => {
    document.body.innerHTML = `<svg id="svgcontent">
      <g class="layer" data-strength="70" data-test-name="At 70"></g>
      <g class="layer" data-strength="90" data-test-name="Hidden" display="none"></g>
      <g class="layer" data-diode="1" data-strength="90" data-test-name="Diode"></g>
    </svg>`;

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(true);
    expect(mockShowConfirmPromptDialog).not.toHaveBeenCalled();
  });

  test('no confirmation when it was turned off', async () => {
    mockRead.mockReturnValue(true);

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(true);
    expect(mockShowConfirmPromptDialog).not.toHaveBeenCalled();
  });

  test('high power models are not checked', async () => {
    expect(await handleExportAlerts({ ...beamo, model: 'ado1' }, i18n.lang)).toBe(true);
    expect(mockShowConfirmPromptDialog).not.toHaveBeenCalled();
  });
});

describe('test handleExportAlerts objects outside the work area', () => {
  const beamo = { model: 'fbm1', serial: 'serial', version: '5.0.0' } as IDeviceInfo;
  const outsideAlerts = () => mockPopUp.mock.calls.filter(([args]) => args.id === 'objects-outside-work-area');

  beforeEach(() => {
    jest.clearAllMocks();
    mockPopUp.mockReset();
    document.body.innerHTML = '<svg id="svgcontent"><g class="layer"></g></svg>';
    mockRead.mockReturnValue(true);
    mockCountObjectsOutsideWorkarea.mockReturnValue(1);
  });

  afterEach(() => {
    mockCountObjectsOutsideWorkarea.mockReturnValue(0);
    mockIsInnerEngravingActive.mockReturnValue(false);
  });

  test('asks with Cancel focused first and Continue second, every time', async () => {
    mockCountObjectsOutsideWorkarea.mockReturnValue(3);
    mockPopUp.mockImplementation((args) => args.buttons?.[0].onClick());

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(false);
    expect(outsideAlerts()).toHaveLength(1);

    const [args] = outsideAlerts()[0];

    expect(args).toMatchObject({
      caption: 'Check the work area',
      footerLayout: 'stack-below-600',
      message:
        'Object bounds extend outside the work area. Parts outside it may not be processed.\nObjects to check: 3',
      messageIcon: 'warning',
    });
    expect(args.checkbox).toBeUndefined();
    expect(args.buttons.map(({ label }) => label)).toEqual(['Cancel', 'Continue']);
    expect(args.buttons[0]).toMatchObject({ autoFocus: true, isDismiss: true });
    expect(args.buttons[1].autoFocus).toBeUndefined();
    expect(args.buttons[1].isDismiss).toBeUndefined();

    // no "don't show again": the next Start asks again
    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(false);
    expect(outsideAlerts()).toHaveLength(2);
    expect(mockWrite).not.toHaveBeenCalled();
  });

  test('Continue runs the remaining checks', async () => {
    const promark = { model: 'fpm1', serial: 'serial', version: '5.0.0' } as IDeviceInfo;

    mockRead.mockReturnValue(false);
    mockGetDocumentLensProfile.mockReturnValue({ key, source: 'fallback' });
    mockPopUp.mockImplementation((args) => {
      if (args.id === 'objects-outside-work-area') args.buttons[1].onClick();
      else args.callbacks[1]();
    });

    expect(await handleExportAlerts(promark, i18n.lang)).toBe(true);
    expect(mockPopUp.mock.calls.map(([args]) => args.id)).toEqual(['objects-outside-work-area', 'lens-not-calibrated']);
  });

  test('no warning when everything is inside', async () => {
    mockCountObjectsOutsideWorkarea.mockReturnValue(0);

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(true);
    expect(outsideAlerts()).toHaveLength(0);
  });

  test('inner engraving keeps its own checks and does not count 2D objects', async () => {
    mockIsInnerEngravingActive.mockReturnValue(true);

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(true);
    expect(mockCountObjectsOutsideWorkarea).not.toHaveBeenCalled();
    expect(outsideAlerts()).toHaveLength(0);
  });
});

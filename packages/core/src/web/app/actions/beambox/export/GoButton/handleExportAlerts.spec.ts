import i18n from '@core/helpers/i18n';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { handleExportAlerts } from './handleExportAlerts';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

jest.mock('@core/app/actions/canvas/curveEngravingModeController', () => ({ hasArea: () => false }));

const mockShowConfirmPromptDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showConfirmPromptDialog: (...args: any[]) => mockShowConfirmPromptDialog(...args),
}));

const mockAutoFeeder = jest.fn(() => false);

jest.mock('@core/helpers/addOn', () => ({ getAutoFeeder: () => mockAutoFeeder() }));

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

const mockCutWarnings = jest.fn((_layers: Element[]) => ({ missingVectors: [] as Element[], mixed: false }));
const mockFillAlert = jest.fn();

jest.mock('@core/helpers/layer/check-cut-layer-fill', () => ({
  getCutLayerWarnings: (layers: Element[]) => mockCutWarnings(layers),
  showCutLayerFillAlert: () => mockFillAlert(),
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

const promark = { model: 'fpm1', serial: 'serial', version: '5.0.0' } as IDeviceInfo;
const key = { innerEngraving: false, workarea: 110 };

describe('Auto Feeder panel guidance', () => {
  const beamo = { model: 'fbm1', version: '4.3.10' } as IDeviceInfo;

  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
    mockRead.mockReturnValue(false);
    mockPopUp.mockImplementation(({ callbacks }) => callbacks());
  });

  test('keeps the origin instructions, animation and opt-out on the same beamo prompt', async () => {
    mockAutoFeeder.mockReturnValueOnce(true);
    mockPopUp.mockImplementationOnce(({ checkbox }) => checkbox.callbacks());

    await expect(handleExportAlerts(beamo, i18n.lang)).resolves.toBe(true);
    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const { animationSrcs, message } = mockPopUp.mock.lastCall[0];

    expect(animationSrcs).toHaveLength(2);
    expect(message).toContain(i18n.lang.support.connection.feeder_mode);
    expect(message).toContain(i18n.lang.beambox.popup.auto_feeder_origin);
    expect(mockWrite).toHaveBeenCalledWith('skip-auto-feeder-instruction', true);
  });

  test('leaves the prompt unchanged on a different model', async () => {
    mockAutoFeeder.mockReturnValueOnce(true);

    await handleExportAlerts({ ...beamo, model: 'fbb2' }, i18n.lang);
    expect(mockPopUp.mock.lastCall[0].message).toBe(i18n.lang.beambox.popup.auto_feeder_origin);
  });

  test('stays silent outside Auto Feeder mode and after opt-out', async () => {
    await handleExportAlerts(beamo, i18n.lang);
    mockRead.mockImplementation((key) => key === 'skip-auto-feeder-instruction');
    mockAutoFeeder.mockReturnValueOnce(true);
    await handleExportAlerts(beamo, i18n.lang);
    expect(mockPopUp).not.toHaveBeenCalled();
  });
});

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

  test.each([
    ['xlink:href', '0007'],
    ['xlink:href', '12:part'],
    ['href', 'outline'],
  ])('Continue still checks the speed of a symbol with %s="#%s"', async (attr, id) => {
    document.body.innerHTML = `<svg id="svgcontent" xmlns:xlink="http://www.w3.org/1999/xlink">
      <defs><symbol id="${id}"><path d="M0 0h10" fill="none" stroke="black"/></symbol></defs>
      <g class="layer" data-test-name="Artwork"><image href="sample"/></g>
      <g class="layer" data-speed="100" data-test-name="Outline"><use ${attr}="#${id}"/></g>
    </svg>`;
    mockCutWarnings.mockImplementationOnce(([artwork]) => ({ missingVectors: [artwork], mixed: false }));
    mockPopUp.mockImplementationOnce(({ buttons }) => buttons[1].onClick());
    press(1);

    await expect(handleExportAlerts(beamo, i18n.lang)).resolves.toBe(true);
    expect(mockPopUp.mock.calls[0][0].id).toBe('cut-layer-no-vector');
    expect(speedAlerts()).toHaveLength(1);
    expect(SymbolMaker.switchImageSymbolForAll).toHaveBeenNthCalledWith(1, false);
    expect(SymbolMaker.switchImageSymbolForAll).toHaveBeenNthCalledWith(2, true);
  });

  test('restores image symbols if reading vector geometry fails', async () => {
    const layer = document.querySelector('g.layer')!;

    jest.spyOn(layer, 'querySelectorAll').mockImplementationOnce(() => {
      throw new Error('Cannot read geometry');
    });

    await expect(handleExportAlerts(beamo, i18n.lang)).rejects.toThrow('Cannot read geometry');
    expect(SymbolMaker.switchImageSymbolForAll).toHaveBeenNthCalledWith(1, false);
    expect(SymbolMaker.switchImageSymbolForAll).toHaveBeenNthCalledWith(2, true);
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

  test('BeamGo has no laser tube to protect', async () => {
    expect(await handleExportAlerts({ ...beamo, model: 'fbg1', version: 'V2.0.79' }, i18n.lang)).toBe(true);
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

describe('cutting layers without vectors', () => {
  const beamo = { model: 'fbm1', serial: 'serial', version: '5.0.0' } as IDeviceInfo;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRead.mockReturnValue(true);
    document.body.innerHTML =
      '<svg id="svgcontent"><g class="layer" data-test-name="Left"/><g class="layer" display="none"/>' +
      '<g class="layer" data-test-name="Right"/></svg>';
  });

  test.each(['cancel', 'close', 'continue'])('lists the visible layers once on %s', async (choice) => {
    mockCutWarnings.mockImplementationOnce((layers) => ({ missingVectors: layers, mixed: true }));
    mockPopUp.mockImplementation(({ buttons, onClose }) => {
      if (choice === 'close') onClose();
      else buttons[choice === 'continue' ? 1 : 0].onClick();
    });

    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(choice === 'continue');
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp.mock.lastCall[0]).toMatchObject({
      buttons: [
        expect.objectContaining({ autoFocus: true, isDismiss: true, label: i18n.lang.alert.cancel }),
        expect.objectContaining({ label: i18n.lang.beambox.popup.still_continue }),
      ],
      id: 'cut-layer-no-vector',
      message: `${i18n.lang.beambox.popup.cut_layer_no_vector}\n\nLeft\nRight`,
    });
    expect(mockFillAlert).not.toHaveBeenCalled();
  });

  test('preserves the original optional reminder for mixed layers', async () => {
    mockCutWarnings.mockReturnValueOnce({ missingVectors: [], mixed: true });
    expect(await handleExportAlerts(beamo, i18n.lang)).toBe(true);
    expect(mockFillAlert).toHaveBeenCalledTimes(1);
    expect(mockPopUp).not.toHaveBeenCalled();
  });
});

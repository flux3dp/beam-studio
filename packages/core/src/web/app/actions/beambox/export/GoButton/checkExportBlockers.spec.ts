import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
}));

const mockExecuteFirmwareUpdate = jest.fn();

jest.mock('@core/app/actions/beambox/menuDeviceActions', () => ({
  executeFirmwareUpdate: (...args: any[]) => mockExecuteFirmwareUpdate(...args),
}));

const mockHasArea = jest.fn();

jest.mock('@core/app/actions/canvas/curveEngravingModeController', () => ({ hasArea: () => mockHasArea() }));

const mockHasModuleLayer = jest.fn();

jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({
  hasModuleLayer: (...args: any[]) => mockHasModuleLayer(...args),
}));

// shared __mocks__ stub returns 'configName' for every key; read the two keys this check needs
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (layer: Element, key: string) =>
    key === 'module' ? Number(layer.getAttribute('data-module') || 15) : Number(layer.getAttribute(`data-${key}`) || 0),
}));

const mockCheckVersion = jest.fn();

jest.mock('@core/helpers/api/swiftray-client', () => ({
  swiftrayClient: { checkVersion: (...args: any[]) => mockCheckVersion(...args) },
}));

const mockWorkarea = { model: 'fbm1' };

jest.mock('@core/app/svgedit/workarea', () => mockWorkarea);

// the shared mock is always dev; the Ador firmware blocks only run outside dev. The default export
// is replaced in place because other modules call it while this spec is still importing.
jest.mock('@core/helpers/is-dev', () => ({
  ...jest.requireActual('@mocks/@core/helpers/is-dev'),
  __esModule: true,
  default: jest.fn(() => true),
}));

const mockShowFirmwareTooOldAlert = jest.fn();

jest.mock('../showFirmwareTooOldAlert', () => ({
  showFirmwareTooOldAlert: (...args: any[]) => mockShowFirmwareTooOldAlert(...args),
}));

const mockShowUnavailableWorkareaAlert = jest.fn();

jest.mock('../showUnavailableWorkareaAlert', () => ({
  showUnavailableWorkareaAlert: (...args: any[]) => mockShowUnavailableWorkareaAlert(...args),
}));

import isDev from '@core/helpers/is-dev';

import { checkExportBlockers } from './checkExportBlockers';

const mockIsDev = isDev as jest.Mock;
const { lang } = i18n;

const run = (device: Partial<IDeviceInfo>) =>
  checkExportBlockers({ model: 'fbm1', version: '5.0.0', ...device } as IDeviceInfo, lang);

const setLayer = (attrs: Record<string, string>, inner = '') => {
  // innerHTML would lowercase data-laserFrequency, the app writes it with setAttribute
  document.body.innerHTML = `<svg id="svgcontent"><g class="layer">${inner}</g></svg>`;

  const layer = document.querySelector('g.layer')!;

  Object.entries(attrs).forEach(([key, value]) => layer.setAttribute(key, value));
};

const alertIds = () => mockPopUp.mock.calls.map(([args]) => args.id);
const alertMessages = () => mockPopUp.mock.calls.map(([args]) => args.message);

describe('checkExportBlockers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPopUp.mockReset();
    mockCheckVersion.mockReset();
    document.body.innerHTML = '<svg id="svgcontent"><g class="layer"></g></svg>';
    mockWorkarea.model = 'fbm1';
    mockIsDev.mockReturnValue(false);
    mockHasArea.mockReturnValue(false);
    mockHasModuleLayer.mockReturnValue(false);
    mockCheckVersion.mockReturnValue(true);
    useDocumentStore.setState({ 'enable-job-origin': false, rotary_mode: false });
  });

  test('passes when nothing blocks the job', async () => {
    expect(await run({})).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockShowFirmwareTooOldAlert).not.toHaveBeenCalled();
    expect(mockShowUnavailableWorkareaAlert).not.toHaveBeenCalled();
  });

  describe('curve engraving with modules on Beambox II', () => {
    beforeEach(() => {
      mockWorkarea.model = 'fbm2';
      mockHasArea.mockReturnValue(true);
      mockHasModuleLayer.mockReturnValue(true);
    });

    test('blocks', async () => {
      expect(await run({ model: 'fbm2', version: '6.5.3' })).toBe(false);
      expect(alertMessages()).toEqual([lang.beambox.popup.no_curve_engraving_with_modules]);
      expect(mockHasModuleLayer).toHaveBeenCalledWith(expect.any(Array), { checkRepeat: true, checkVisible: true });
    });

    test('does not block without a curve engraving area', async () => {
      mockHasArea.mockReturnValue(false);
      expect(await run({ model: 'fbm2', version: '6.5.3' })).toBe(true);
    });
  });

  describe.each([
    ['PWM image', 'pwm_unavailable', '4.3.3', {}, '<image data-pwm="1"></image>'],
    ['job origin', 'job_origin_unavailable', '4.3.4', {}, ''],
  ])('%s on old firmware', (name, messageKey, version, attrs, inner) => {
    beforeEach(() => {
      setLayer(attrs, inner);

      if (name === 'job origin') useDocumentStore.setState({ 'enable-job-origin': true });
    });

    test('blocks and offers the firmware update', async () => {
      mockPopUp.mockImplementation(({ onConfirm }) => onConfirm());

      const device = { model: 'fbm1', version } as IDeviceInfo;

      expect(await checkExportBlockers(device, lang)).toBe(false);
      expect(alertMessages()).toEqual([lang.topbar.alerts[messageKey]]);
      expect(mockExecuteFirmwareUpdate).toHaveBeenCalledWith(device);
    });

    test('blocks without updating on Cancel', async () => {
      mockPopUp.mockImplementation(({ onCancel }) => onCancel());
      expect(await run({ version })).toBe(false);
      expect(mockExecuteFirmwareUpdate).not.toHaveBeenCalled();
    });

    test('passes on new firmware', async () => {
      expect(await run({ version: '4.3.5' })).toBe(true);
      expect(mockPopUp).not.toHaveBeenCalled();
    });
  });

  test.each([
    ['fbm1', '4.3.3', '4.3.4'],
    ['ado1', '5.3.3', '5.3.4'],
  ] as const)('applies the %s PWM boundary to visible grouped bitmap copies', async (model, old, supported) => {
    const body = '<g><use data-bitmap="1" data-pwm="1" href="#photo"/></g>';

    mockWorkarea.model = model;
    mockPopUp.mockImplementation(({ onCancel }) => onCancel());
    setLayer({ display: 'none' }, body);
    expect(await run({ model, version: old })).toBe(true);
    setLayer({}, body);
    expect(await run({ model, version: supported })).toBe(true);
    expect(await run({ model, version: old })).toBe(false);
    expect(alertMessages()).toEqual([lang.topbar.alerts.pwm_unavailable]);
  });

  test('ignores PWM copies on an inactive canvas', async () => {
    useCanvasesStore.setState({
      activeCanvasId: 'front',
      canvases: [
        { id: 'front', name: 'Front' },
        { id: 'back', name: 'Back' },
      ],
    });
    setLayer({ 'data-canvas-id': 'back' }, '<use data-bitmap="1" data-pwm="1" href="#photo"/>');
    mockPopUp.mockImplementation(({ onCancel }) => onCancel());
    expect(await run({ version: '4.3.3' })).toBe(true);
    useCanvasesStore.setState({ activeCanvasId: 'back' });
    expect(await run({ version: '4.3.3' })).toBe(false);
    expect(alertMessages()).toEqual([lang.topbar.alerts.pwm_unavailable]);
  });

  describe('laser frequency', () => {
    const laserFrequencyAlerts = () =>
      mockPopUp.mock.calls.filter(([args]) => args.message === lang.topbar.alerts.laser_frequency_unavailable);

    it('should block and offer firmware update on old firmware', async () => {
      setLayer({ 'data-laserFrequency': '72' });
      mockPopUp.mockImplementation(({ onConfirm }) => onConfirm());

      const device = { model: 'fbm2', version: '6.5.2' } as IDeviceInfo;

      mockWorkarea.model = 'fbm2';
      expect(await checkExportBlockers(device, lang)).toBe(false);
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
      mockWorkarea.model = model;
      await checkExportBlockers({ model, version } as IDeviceInfo, lang);
      expect(laserFrequencyAlerts()).toHaveLength(0);
    });
  });

  test.each([
    ['an STL object', 'data-stl', 'SWIFTRAY_SUPPORT_STL'],
    ['a photo 3D object', 'data-stl-photo', 'SWIFTRAY_SUPPORT_POINT_CLOUD'],
  ])('blocks %s when Swiftray is too old (its own alert)', async (_, attr, versionKey) => {
    setLayer({}, `<rect ${attr}="1"></rect>`);
    mockCheckVersion.mockImplementation((key: string) => key !== versionKey);
    expect(await run({})).toBe(false);
    expect(mockCheckVersion).toHaveBeenCalledWith(versionKey);
  });

  test('blocks Promark rotary when Swiftray is too old (its own alert)', async () => {
    mockWorkarea.model = 'fpm1';
    useDocumentStore.setState({ rotary_mode: true });
    mockCheckVersion.mockImplementation((key: string) => key !== 'PROMARK_ROTARY');
    expect(await run({ model: 'fpm1', version: '5.0.0' })).toBe(false);

    useDocumentStore.setState({ rotary_mode: false });
    expect(await run({ model: 'fpm1', version: '5.0.0' })).toBe(true);
  });

  test('forces an update on 4.1.1, except for HEXA', async () => {
    expect(await run({ version: '4.1.1' })).toBe(false);
    expect(alertIds()).toEqual(['4.1.1-version-alert']);
    expect(alertMessages()).toEqual([lang.update.firmware.force_update_message]);
    mockPopUp.mock.calls[0][0].callbacks();
    expect(mockExecuteFirmwareUpdate).toHaveBeenCalledTimes(1);

    mockPopUp.mockClear();
    mockWorkarea.model = 'fhexa1';
    expect(await run({ model: 'fhexa1', version: '4.1.1' })).toBe(true);
  });

  test('forces an update for rotary on 4.1.5 / 4.1.6', async () => {
    useDocumentStore.setState({ rotary_mode: true });
    expect(await run({ version: '4.1.6' })).toBe(false);
    expect(alertIds()).toEqual(['4.1.5,6-rotary-alert']);
  });

  test('forces an update on Ador firmware without FCODE_V3 outside dev only', async () => {
    mockWorkarea.model = 'ado1';
    expect(await run({ model: 'ado1', version: '5.1.17' })).toBe(false);
    expect(alertIds()).toEqual(['ador-fcode-v3']);

    mockPopUp.mockClear();
    mockIsDev.mockReturnValue(true);
    expect(await run({ model: 'ado1', version: '5.1.17' })).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test('forces an update for Ador rotary', async () => {
    mockWorkarea.model = 'ado1';
    useDocumentStore.setState({ rotary_mode: true });
    expect(await run({ model: 'ado1', version: '5.3.1' })).toBe(false);
    expect(alertIds()).toEqual(['ador-rotary']);
  });

  test('stops with #814 below the usable version', async () => {
    expect(await run({ version: '1.4.8' })).toBe(false);
    expect(mockShowFirmwareTooOldAlert).toHaveBeenCalledWith('fatal-occurred');
  });

  test('BeamGo is not held to the Beambox firmware line, nor sent to an update for a PWM image', async () => {
    mockWorkarea.model = 'fbg1';
    document.body.innerHTML = '<svg id="svgcontent"><g class="layer"><image data-pwm="1"></image></g></svg>';
    expect(await run({ model: 'fbg1', version: 'V2.0.79' })).toBe(true);
    expect(mockShowFirmwareTooOldAlert).not.toHaveBeenCalled();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test('stops with #804 when the work area is not allowed on the machine', async () => {
    mockWorkarea.model = 'fbm2';
    expect(await run({})).toBe(false);
    expect(mockShowUnavailableWorkareaAlert).toHaveBeenCalledWith();
  });

  test('a firmware block comes before #804', async () => {
    mockWorkarea.model = 'fbm2';
    expect(await run({ version: '1.4.8' })).toBe(false);
    expect(mockShowFirmwareTooOldAlert).toHaveBeenCalledTimes(1);
    expect(mockShowUnavailableWorkareaAlert).not.toHaveBeenCalled();
  });
});

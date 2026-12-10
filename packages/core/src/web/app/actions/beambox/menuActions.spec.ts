const mockIsCanvasEmpty = jest.fn();

jest.mock('@core/helpers/layer/checkContent', () => ({ isCanvasEmpty: () => mockIsCanvasEmpty() }));

const mockExportAsBVG = jest.fn();
const mockExportAsImage = jest.fn();
const mockExportAsSVG = jest.fn();

jest.mock('@core/helpers/file/export', () => ({
  exportAsBVG: (...args: unknown[]) => mockExportAsBVG(...args),
  exportAsImage: (...args: unknown[]) => mockExportAsImage(...args),
  exportAsSVG: (...args: unknown[]) => mockExportAsSVG(...args),
}));

const mockExportFcode = jest.fn();

jest.mock('@core/app/actions/beambox/export-funcs', () => ({ exportFcode: () => mockExportFcode() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));

jest.mock('@core/app/actions/alert-caller', () => ({}));
jest.mock('@core/app/actions/beambox/svgeditor-function-wrapper', () => ({}));
jest.mock('@core/app/actions/beambox/tutorials', () => ({}));
jest.mock('@core/app/actions/canvas/curveEngravingModeController', () => ({}));

const mockShowNetworkTestingPanel = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showNetworkTestingPanel: (...args: unknown[]) => mockShowNetworkTestingPanel(...args),
}));

const mockGetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => mockGetSelectedDevice(),
}));
jest.mock('@core/app/actions/message-caller', () => ({}));
jest.mock('@core/app/components/dialogs/Flux101', () => ({}));
jest.mock('@core/app/components/dialogs/image', () => ({}));
jest.mock('@core/app/components/dialogs/MaintenanceChecklist/showMaintenanceChecklist', () => ({}));
jest.mock('@core/app/components/dialogs/OffsetModal', () => ({}));
jest.mock('@core/app/components/dialogs/PrintAndCut', () => ({}));
jest.mock('@core/app/components/dialogs/RotarySettings', () => ({}));
jest.mock('@core/app/components/settings/modal/SettingsModal', () => ({}));
jest.mock('@core/app/constants/media-tutorials', () => ({}));
jest.mock('@core/app/stores/globalPreferenceStore', () => ({}));
jest.mock('@core/app/svgedit/autoAlign', () => ({}));
jest.mock('@core/app/svgedit/history/utils', () => ({}));
jest.mock('@core/app/svgedit/operations/clipboard', () => ({}));
jest.mock('@core/app/svgedit/operations/disassembleUse', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/app/widgets/dockable/utils', () => ({}));
jest.mock('@core/helpers/api/flux-id', () => ({}));
jest.mock('@core/helpers/check-questionnaire', () => ({}));
jest.mock('@core/helpers/eventEmitterFactory', () => ({}));
jest.mock('@core/helpers/hashHelper', () => ({}));
jest.mock('@core/helpers/image-edit', () => ({}));
jest.mock('@core/helpers/menubar/view', () => ({}));
jest.mock('@core/helpers/output-error', () => ({}));
jest.mock('@core/implementations/browser', () => ({}));

import menuActions from './menuActions';

describe('export menu actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('on an empty canvas', () => {
    beforeEach(() => mockIsCanvasEmpty.mockReturnValue(true));

    it('does not export SVG, PNG or JPG', async () => {
      await menuActions.EXPORT_SVG();
      await menuActions.EXPORT_PNG();
      await menuActions.EXPORT_JPG();

      expect(mockIsCanvasEmpty).toHaveBeenCalledTimes(3);
      expect(mockExportAsSVG).not.toHaveBeenCalled();
      expect(mockExportAsImage).not.toHaveBeenCalled();
    });

    it('does not export a FLUX task', () => {
      menuActions.EXPORT_FLUX_TASK();

      expect(mockExportFcode).not.toHaveBeenCalled();
    });

    it('still exports BVG', async () => {
      await menuActions.EXPORT_BVG();

      expect(mockExportAsBVG).toHaveBeenCalledTimes(1);
      expect(mockIsCanvasEmpty).not.toHaveBeenCalled();
    });
  });

  it('exports SVG, PNG and JPG when the canvas has content', async () => {
    mockIsCanvasEmpty.mockReturnValue(false);

    await menuActions.EXPORT_SVG();
    await menuActions.EXPORT_PNG();
    await menuActions.EXPORT_JPG();

    expect(mockExportAsSVG).toHaveBeenCalledTimes(1);
    expect(mockExportAsImage).toHaveBeenNthCalledWith(1, 'png');
    expect(mockExportAsImage).toHaveBeenNthCalledWith(2, 'jpg');
  });
});

describe('NETWORK_TESTING', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('prefills the IP of the selected machine', () => {
    mockGetSelectedDevice.mockReturnValue({ ipaddr: '192.168.1.5' });
    menuActions.NETWORK_TESTING();

    expect(mockShowNetworkTestingPanel).toHaveBeenCalledWith('192.168.1.5');
  });

  it.each([null, { ipaddr: '0.0.0.0' }, { ipaddr: '' }, { ipaddr: 'usb' }])(
    'leaves the field empty for %p',
    (device) => {
      mockGetSelectedDevice.mockReturnValue(device);
      menuActions.NETWORK_TESTING();

      expect(mockShowNetworkTestingPanel).toHaveBeenCalledWith(undefined);
    },
  );
});

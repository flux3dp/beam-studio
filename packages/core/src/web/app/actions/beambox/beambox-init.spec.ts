jest.mock('@core/app/actions/beambox/beambox-preference', () => ({ migrate: jest.fn() }));

jest.mock('@core/app/actions/canvas/boundaryDrawer', () => ({ boundaryDrawer: { registerEvents: jest.fn() } }));

const mockShowChangLog = jest.fn(({ callback }: { callback: () => void }) => callback());

const mockShowMediaTutorial = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showChangLog: (...args: Parameters<typeof mockShowChangLog>) => mockShowChangLog(...args),
  showMediaTutorial: (...args: any[]) => mockShowMediaTutorial(...args),
}));
jest.mock('@core/app/actions/tabController', () => ({ getIsWelcomeTab: () => false }));
jest.mock('@core/app/components/dialogs/ConnectionIssueGuide/registerConnectionIssueGuide', () => ({
  registerConnectionIssueGuide: jest.fn(),
}));

let mockLocalEnabled = true;

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: {
    getState: () => ({ set: jest.fn(), 'svg-preprocessing': mockLocalEnabled, 'use-auto-exposure': true }),
  },
}));
jest.mock('@core/app/stores/storageStore', () => ({ getStorage: jest.fn(), setStorage: jest.fn() }));
jest.mock('@core/app/svgedit/text/textedit', () => ({ initCurText: jest.fn() }));
jest.mock('@core/helpers/alert-helper', () => ({ registerAlertEvents: jest.fn() }));

const mockAnnouncementInit = jest.fn();

jest.mock('@core/helpers/announcement-helper', () => ({ init: (...args: any[]) => mockAnnouncementInit(...args) }));
jest.mock('@core/helpers/api/ai-extension', () => ({ init: jest.fn() }));
jest.mock('@core/helpers/api/cloud', () => ({ recordActivity: jest.fn() }));

jest.mock('@core/helpers/api/discover', () => ({ discoverManager: { setMaster: jest.fn() } }));

const mockGetPreference = jest.fn();

jest.mock('@core/helpers/api/flux-id', () => ({
  __esModule: true,
  default: {
    getPreference: (...args: any[]) => mockGetPreference(...args),
    init: jest.fn().mockResolvedValue(undefined),
    setPreference: jest.fn(),
  },
  recordMachines: jest.fn(),
}));
jest.mock('@core/helpers/auto-save-helper', () => ({ init: jest.fn() }));
jest.mock('@core/helpers/device/camera/autoFullAreaPreview', () => ({ registerAutoFullAreaPreview: jest.fn() }));
jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({ registerPromarkButtonHandler: jest.fn() }));
jest.mock('@core/helpers/device/promark/registerPromarkInfoListener', () => jest.fn());
jest.mock('@core/helpers/fonts/fontHelper', () => ({ refreshWebFontCatalog: jest.fn() }));
jest.mock('@core/helpers/fonts/fontInitialization', () => ({ initializeAllFonts: jest.fn() }));

const mockAskAndInitSentry = jest.fn();
const mockShowUpdatePathEngineDialog = jest.fn();
const mockWarmUp = jest.fn();

jest.mock('@core/helpers/svg-preprocessing/client', () => ({ warmUpSvgEngine: () => mockWarmUp() }));

jest.mock('@core/helpers/initialization', () => ({
  askAndInitSentry: (...args: any[]) => mockAskAndInitSentry(...args),
  initializeDefaultFont: jest.fn(),
  showUpdatePathEngineDialog: (...args: any[]) => mockShowUpdatePathEngineDialog(...args),
}));

const mockIsWeb = jest.fn(() => false);

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockMarkFirstLinkPending = jest.fn();

jest.mock('@core/helpers/machineChecklist/progress', () => ({
  markFirstLinkPending: () => mockMarkFirstLinkPending(),
}));
jest.mock('@core/helpers/maintenance/usageTracker', () => ({ registerMaintenanceUsageTracker: jest.fn() }));
jest.mock('@core/helpers/materials/material-apply', () => ({ initMaterialBrowser: jest.fn() }));
jest.mock('@core/helpers/query', () => ({ prefetchAiConfig: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@core/helpers/symbol-helper/registerImageSymbolEvents', () => jest.fn());
jest.mock('@core/implementations/menu', () => ({ init: jest.fn() }));

const mockStorage: Record<string, unknown> = {};

jest.mock('@core/implementations/storage', () => ({
  get: (key: string) => mockStorage[key],
  removeAt: (key: string) => {
    delete mockStorage[key];
  },
  set: (key: string, value: unknown) => {
    mockStorage[key] = value;
  },
}));

import BeamboxInit from './beambox-init';

/** Lets the awaited steps run */
const flush = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

describe('test BeamboxInit start-up dialogs', () => {
  let beamboxInit: BeamboxInit;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(mockStorage).forEach((key) => delete mockStorage[key]);
    mockAskAndInitSentry.mockResolvedValue(undefined);
    mockShowUpdatePathEngineDialog.mockResolvedValue(undefined);
    mockIsWeb.mockReturnValue(false);
    mockLocalEnabled = true;
    window.FLUX = { version: '1.0.0' } as typeof window.FLUX;
    beamboxInit = new BeamboxInit();
  });

  test('after first-run setup only the unanswered consent question comes before the canvas', async () => {
    let answerConsent: () => void = () => {};

    mockStorage['new-user'] = true;
    mockAskAndInitSentry.mockReturnValue(new Promise<void>((resolve) => (answerConsent = resolve)));

    const done = beamboxInit.showStartUpDialogs();

    await flush();
    // the one-time passive link is armed; nothing else runs until consent is answered
    expect(mockMarkFirstLinkPending).toHaveBeenCalledTimes(1);
    expect(mockShowUpdatePathEngineDialog).not.toHaveBeenCalled();
    expect(mockStorage['new-user']).toBe(true);

    answerConsent();
    await done;

    expect(mockShowMediaTutorial).not.toHaveBeenCalled();
    expect(mockShowChangLog).not.toHaveBeenCalled();
    expect(mockAnnouncementInit).not.toHaveBeenCalled();
    // new-user defaults without the upgrade question
    expect(mockShowUpdatePathEngineDialog).toHaveBeenCalledWith(true);
    expect(mockWarmUp).not.toHaveBeenCalled();
    expect(mockStorage['new-user']).toBeUndefined();
    expect(mockStorage['last-installed-version']).toBe('1.0.0');
  });

  test('no gesture lesson on a touch screen, and no dismissal flag written for it', async () => {
    mockIsWeb.mockReturnValue(true);
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 });
    mockStorage['new-user'] = true;

    await beamboxInit.showStartUpDialogs();

    expect(mockGetPreference).not.toHaveBeenCalled();
    expect(mockShowMediaTutorial).not.toHaveBeenCalled();
    expect(mockStorage['did-gesture-tutorial']).toBeUndefined();
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 0 });
  });

  test('a first visit without a recorded version (an account on a new browser) gets no announcement', async () => {
    await beamboxInit.showStartUpDialogs();

    expect(mockMarkFirstLinkPending).not.toHaveBeenCalled();
    expect(mockShowChangLog).not.toHaveBeenCalled();
    expect(mockAnnouncementInit).not.toHaveBeenCalled();
    expect(mockShowUpdatePathEngineDialog).toHaveBeenCalledWith(true);
    expect(mockWarmUp).not.toHaveBeenCalled();
    expect(mockStorage['last-installed-version']).toBe('1.0.0');
  });

  test.each([true, false])('web editor starts without waiting for WASM when enabled is %s', async (enabled) => {
    mockIsWeb.mockReturnValue(true);
    mockLocalEnabled = enabled;
    mockStorage['last-installed-version'] = '1.0.0';
    mockWarmUp.mockReturnValueOnce(new Promise(() => {}));

    await beamboxInit.showStartUpDialogs();

    expect(mockWarmUp).toHaveBeenCalledTimes(enabled ? 1 : 0);
    expect(mockAnnouncementInit).toHaveBeenCalledWith(false);
    expect(mockShowUpdatePathEngineDialog).toHaveBeenCalledWith(false);
  });

  test('an upgrade keeps its change log and announcements, and offers no introduction', async () => {
    mockStorage['last-installed-version'] = '0.9.0';

    await beamboxInit.showStartUpDialogs();

    expect(mockShowChangLog).toHaveBeenCalledTimes(1);
    expect(mockAnnouncementInit).toHaveBeenCalledWith(false);
    expect(mockShowUpdatePathEngineDialog).toHaveBeenCalledWith(false);
    expect(mockWarmUp).not.toHaveBeenCalled();
    expect(mockAnnouncementInit.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockShowUpdatePathEngineDialog.mock.invocationCallOrder[0],
    );
    expect(mockMarkFirstLinkPending).not.toHaveBeenCalled();
    expect(mockShowMediaTutorial).not.toHaveBeenCalled();
    expect(mockStorage['last-installed-version']).toBe('1.0.0');

    // the same version again: nothing to show
    await beamboxInit.showStartUpDialogs();
    expect(mockShowChangLog).toHaveBeenCalledTimes(1);
  });
});

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));
jest.mock('@core/app/actions/beambox/beambox-preference', () => ({ migrate: jest.fn() }));

const mockStartNewUserTutorial = jest.fn();
const mockStartInterfaceTutorial = jest.fn();

jest.mock('@core/app/actions/beambox/tutorials', () => ({
  startInterfaceTutorial: (...args: any[]) => mockStartInterfaceTutorial(...args),
  startNewUserTutorial: (...args: any[]) => mockStartNewUserTutorial(...args),
}));
jest.mock('@core/app/actions/canvas/boundaryDrawer', () => ({ boundaryDrawer: { registerEvents: jest.fn() } }));

const mockShowChangLog = jest.fn(({ callback }: { callback: () => void }) => callback());

jest.mock('@core/app/actions/dialog-caller', () => ({
  showChangLog: (...args: any[]) => mockShowChangLog(...args),
  showMediaTutorial: jest.fn(),
}));
jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: jest.fn() },
  MessageLevel: { SUCCESS: 'success' },
}));
jest.mock('@core/app/actions/tabController', () => ({ getIsWelcomeTab: () => false }));
jest.mock('@core/app/components/dialogs/ConnectionIssueGuide/registerConnectionIssueGuide', () => ({
  registerConnectionIssueGuide: jest.fn(),
}));

const mockShowFlux101Nudge = jest.fn();

jest.mock('@core/app/components/dialogs/Flux101', () => ({
  showFlux101Nudge: (...args: any[]) => mockShowFlux101Nudge(...args),
}));
jest.mock('@core/app/constants/media-tutorials', () => ({ getGestureIntroduction: jest.fn() }));
jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ set: jest.fn(), 'use-auto-exposure': true }) },
}));

const mockIsMobile = jest.fn();

jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => mockIsMobile() }));
jest.mock('@core/app/stores/storageStore', () => ({ getStorage: jest.fn(), setStorage: jest.fn() }));
jest.mock('@core/app/svgedit/text/textedit', () => ({ initCurText: jest.fn() }));
jest.mock('@core/helpers/alert-helper', () => ({ registerAlertEvents: jest.fn() }));
jest.mock('@core/helpers/announcement-helper', () => ({ init: jest.fn() }));
jest.mock('@core/helpers/api/ai-extension', () => ({ init: jest.fn() }));

const mockAlertConfigRead = jest.fn();
const mockAlertConfigWrite = jest.fn();

jest.mock('@core/helpers/api/alert-config', () => ({
  read: (...args: any[]) => mockAlertConfigRead(...args),
  write: (...args: any[]) => mockAlertConfigWrite(...args),
}));
jest.mock('@core/helpers/api/cloud', () => ({ recordActivity: jest.fn() }));

const mockCheckConnection = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { checkConnection: () => mockCheckConnection(), setMaster: jest.fn() },
}));
jest.mock('@core/helpers/api/flux-id', () => ({
  __esModule: true,
  default: { getPreference: jest.fn(), init: jest.fn().mockResolvedValue(undefined), setPreference: jest.fn() },
  recordMachines: jest.fn(),
}));
jest.mock('@core/helpers/auto-save-helper', () => ({ init: jest.fn() }));
jest.mock('@core/helpers/device/camera/autoFullAreaPreview', () => ({ registerAutoFullAreaPreview: jest.fn() }));
jest.mock('@core/helpers/device/promark/promark-button-handler', () => ({ registerPromarkButtonHandler: jest.fn() }));
jest.mock('@core/helpers/device/promark/registerPromarkInfoListener', () => jest.fn());
jest.mock('@core/helpers/fonts/fontHelper', () => ({ refreshWebFontCatalog: jest.fn() }));
jest.mock('@core/helpers/fonts/fontInitialization', () => ({ initializeAllFonts: jest.fn() }));
jest.mock('@core/helpers/initialization', () => ({
  askAndInitSentry: jest.fn().mockResolvedValue(undefined),
  initializeDefaultFont: jest.fn(),
  showFirstCalibrationDialog: jest.fn().mockResolvedValue(undefined),
  showUpdatePathEngineDialog: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@core/helpers/is-web', () => () => false);
jest.mock('@core/helpers/maintenance/usageTracker', () => ({ registerMaintenanceUsageTracker: jest.fn() }));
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

import MessageCaller from '@core/app/actions/message-caller';

import BeamboxInit from './beambox-init';

/** Lets the awaited steps before and after a dialog run */
const flush = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

describe('test BeamboxInit start-up dialogs', () => {
  let beamboxInit: BeamboxInit;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(mockStorage).forEach((key) => delete mockStorage[key]);
    mockStorage['new-user'] = true;
    mockIsMobile.mockReturnValue(false);
    // discovery has not connected yet, as right after the page loads
    mockCheckConnection.mockReturnValue(false);
    mockAlertConfigRead.mockReturnValue(false);
    window.FLUX = { version: '1.0.0' } as typeof window.FLUX;
    beamboxInit = new BeamboxInit();
  });

  test('asks a new user about the tutorial before any machine has been found', async () => {
    const done = beamboxInit.showStartUpDialogs();

    await flush();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
    expect(mockPopUp.mock.calls[0][0]).toMatchObject({ id: 'ask-tutorial' });
    // nothing after the question runs, and the user is still new, until it is answered
    expect(mockShowFlux101Nudge).not.toHaveBeenCalled();
    expect(mockStorage['new-user']).toBe(true);

    mockPopUp.mock.calls[0][0].onNo();
    await done;
    expect(mockAlertConfigWrite).toHaveBeenCalledWith('skip-interface-tutorial', true);
    expect(mockShowFlux101Nudge).toHaveBeenCalledTimes(1);
    expect(mockStorage['new-user']).toBeUndefined();
    expect(mockStorage['last-installed-version']).toBe('1.0.0');
  });

  test('goes on with start-up when the tutorial cannot start', async () => {
    const done = beamboxInit.showStartUpDialogs();

    await flush();
    mockPopUp.mock.calls[0][0].onYes();
    expect(mockStartNewUserTutorial).toHaveBeenCalledTimes(1);
    await flush();
    expect(mockShowFlux101Nudge).not.toHaveBeenCalled();

    // no machine was found and the user chose to skip
    mockStartNewUserTutorial.mock.calls[0][1]();
    await done;
    expect(mockAlertConfigWrite).toHaveBeenCalledWith('skip-interface-tutorial', true);
    expect(mockShowFlux101Nudge).toHaveBeenCalledTimes(1);
    expect(mockStorage['new-user']).toBeUndefined();
  });

  test('offers a returning user the interface tutorial without a machine too', async () => {
    delete mockStorage['new-user'];
    mockStorage['last-installed-version'] = '1.0.0';

    const done = beamboxInit.showStartUpDialogs();

    await flush();
    mockPopUp.mock.calls[0][0].onYes();
    expect(mockStartInterfaceTutorial).toHaveBeenCalledTimes(1);
    expect(mockStartNewUserTutorial).not.toHaveBeenCalled();
    mockStartInterfaceTutorial.mock.calls[0][0]();
    await done;
    expect(mockAlertConfigWrite).toHaveBeenCalledWith('skip-interface-tutorial', true);
  });

  test.each([
    ['completed', true],
    ['skipped', false],
  ] as const)(
    'records the interface tour as seen when it is %s, with the completion message only when finished',
    async (outcome, showsCompletion) => {
      delete mockStorage['new-user'];
      mockStorage['last-installed-version'] = '1.0.0';

      const done = beamboxInit.showStartUpDialogs();

      await flush();
      mockPopUp.mock.calls[0][0].onYes();
      expect(mockShowFlux101Nudge).not.toHaveBeenCalled();
      mockStartInterfaceTutorial.mock.calls[0][0](outcome);
      await done;
      expect(mockAlertConfigWrite).toHaveBeenCalledWith('skip-interface-tutorial', true);
      expect(MessageCaller.openMessage).toHaveBeenCalledTimes(showsCompletion ? 1 : 0);
      // the start-up sequence goes on exactly once
      expect(mockShowFlux101Nudge).toHaveBeenCalledTimes(1);
    },
  );

  test('gives no completion message when the Getting Started tutorial is ended early', async () => {
    const done = beamboxInit.showStartUpDialogs();

    await flush();
    mockPopUp.mock.calls[0][0].onYes();
    mockStartNewUserTutorial.mock.calls[0][0]('skipped');
    await done;
    expect(mockAlertConfigWrite).toHaveBeenCalledWith('skip-interface-tutorial', true);
    expect(MessageCaller.openMessage).not.toHaveBeenCalled();
    expect(mockShowFlux101Nudge).toHaveBeenCalledTimes(1);
  });

  test('does not ask again once answered, nor on a phone', async () => {
    mockAlertConfigRead.mockImplementation((key: string) => key === 'skip-interface-tutorial');
    await beamboxInit.showStartUpDialogs();
    expect(mockPopUp).not.toHaveBeenCalled();

    mockAlertConfigRead.mockReturnValue(false);
    mockIsMobile.mockReturnValue(true);
    mockStorage['new-user'] = true;
    await beamboxInit.showStartUpDialogs();
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  test('shows the changelog to a returning user only after a recorded version changes', async () => {
    delete mockStorage['new-user'];
    mockAlertConfigRead.mockImplementation((key: string) => key === 'skip-interface-tutorial');

    // nothing recorded yet: a first run on this browser or computer, not an update
    await beamboxInit.showStartUpDialogs();
    expect(mockShowChangLog).not.toHaveBeenCalled();
    expect(mockStorage['last-installed-version']).toBe('1.0.0');

    mockStorage['last-installed-version'] = '0.9.0';
    await beamboxInit.showStartUpDialogs();
    expect(mockShowChangLog).toHaveBeenCalledTimes(1);
    expect(mockStorage['last-installed-version']).toBe('1.0.0');

    await beamboxInit.showStartUpDialogs();
    expect(mockShowChangLog).toHaveBeenCalledTimes(1);
  });
});

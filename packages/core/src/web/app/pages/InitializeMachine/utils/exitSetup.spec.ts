import storage from '@core/implementations/storage';

const mockShowLoadingWindow = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showLoadingWindow: (...args: any[]) => mockShowLoadingWindow(...args),
}));

const mockReload = jest.fn();

jest.mock('@core/app/actions/windowLocation', () => () => mockReload());

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import { completeSetup, exitSetup, isFirstRun } from './exitSetup';

describe('test exitSetup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    window.location.hash = '#/initialize/connect/select-machine-model';
    window.homePage = undefined as any;
    mockIsWeb.mockReturnValue(true);
  });

  test('isFirstRun is true until setup was finished or skipped once', () => {
    expect(isFirstRun()).toBe(true);
    storage.set('printer-is-ready', true);
    expect(isFirstRun()).toBe(false);
  });

  test('skipping on first run marks the user as new and opens the home page', () => {
    exitSetup();

    expect(storage.get('new-user')).toBe(true);
    expect(storage.get('printer-is-ready')).toBe(true);
    expect(mockShowLoadingWindow).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#/studio/welcome');
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test('leaving setup drops the offer to continue it', () => {
    storage.set('setup-last-route', { model: 'fbm2', route: '#/initialize/connect/select-connection-type?model=fbm2' });
    exitSetup();

    expect(storage.get('setup-last-route')).toBeUndefined();
  });

  test('cancelling when adding a machine later does not mark the user as new', () => {
    storage.set('printer-is-ready', true);
    exitSetup();

    expect(storage.get('new-user')).toBeUndefined();
    expect(window.location.hash).toBe('#/studio/welcome');
    expect(mockReload).toHaveBeenCalledTimes(1);
  });

  test('finishing first run on web opens the canvas', () => {
    completeSetup(true);

    expect(window.location.hash).toBe('#/studio/beambox');
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(storage.get('open-editor-after-setup')).toBeUndefined();
  });

  test('finishing first run on desktop opens the home page and asks it to open an editor tab', () => {
    mockIsWeb.mockReturnValue(false);
    completeSetup(true);

    expect(window.location.hash).toBe('#/studio/welcome');
    expect(storage.get('open-editor-after-setup')).toBe(true);
  });

  test('adding another machine on desktop opens no editor tab', () => {
    mockIsWeb.mockReturnValue(false);
    storage.set('printer-is-ready', true);
    completeSetup(false);

    expect(storage.get('open-editor-after-setup')).toBeUndefined();
  });

  test('skipping setup on desktop opens no editor tab', () => {
    mockIsWeb.mockReturnValue(false);
    exitSetup();

    expect(storage.get('open-editor-after-setup')).toBeUndefined();
  });

  test('adding another machine returns to where the user came from', () => {
    window.homePage = '#/studio/beambox';
    completeSetup(false);
    expect(window.location.hash).toBe('#/studio/beambox');

    window.homePage = undefined as any;
    completeSetup(false);
    expect(window.location.hash).toBe('#/studio/welcome');
  });
});

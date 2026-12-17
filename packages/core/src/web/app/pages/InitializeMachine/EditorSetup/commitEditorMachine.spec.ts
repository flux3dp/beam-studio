import { CanvasMode } from '@core/app/constants/canvasMode';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { withCanvasLocked } from '@core/app/svgedit/canvases/canvasLock';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { getWebBackendEndpoint, restoreWebBackend } from '@core/helpers/webBackendEndpoint';
import storage from '@core/implementations/storage';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { SUCCESS: 'success' },
}));

const mockSetSelectedDevice = jest.fn();

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  getSelectedDevice: () => ({ uuid: 'uuid-a' }),
  setSelectedDevice: (...args: unknown[]) => mockSetSelectedDevice(...args),
}));

const mockCanvasState = { mode: 1 };

jest.mock('@core/app/stores/canvas/canvasStore', () => ({ useCanvasStore: { getState: () => mockCanvasState } }));

const mockPreviewState = { isPreviewMode: false, isStarting: false };

jest.mock('@core/app/stores/cameraPreview', () => ({ useCameraPreviewStore: { getState: () => mockPreviewState } }));

const mockGetLatestDeviceInfo = jest.fn();
const mockReconnect = jest.fn();
const mockPoke = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: {
    getLatestDeviceInfo: (...args: unknown[]) => mockGetLatestDeviceInfo(...args),
    poke: (...args: unknown[]) => mockPoke(...args),
    reconnect: () => mockReconnect(),
  },
}));

const mockYieldTo = jest.fn();

jest.mock('@core/helpers/device/background', () => ({ yieldTo: (...args: unknown[]) => mockYieldTo(...args) }));

const mockSetDefaultDelayTable = jest.fn();

jest.mock('@core/helpers/device/defaultDelayTable', () => ({
  setDefaultDelayTable: (...args: unknown[]) => mockSetDefaultDelayTable(...args),
}));

const mockSelect = jest.fn();

jest.mock('@core/helpers/device-master', () => ({ select: (...args: unknown[]) => mockSelect(...args) }));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

import commitEditorMachine from './commitEditorMachine';

const device = {
  ipaddr: '192.168.1.34',
  model: 'fbb2',
  name: 'Classroom B',
  serial: 'FAKE0001',
  uuid: 'uuid-b',
} as IDeviceInfo;

describe('commitEditorMachine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
    localStorage.clear();
    mockIsWeb.mockReturnValue(false);
    mockCanvasState.mode = 1;
    mockPreviewState.isPreviewMode = false;
    mockPreviewState.isStarting = false;
    mockGetLatestDeviceInfo.mockReturnValue({ ...device, st_id: 0 });
    mockYieldTo.mockResolvedValue(true);
    mockSelect.mockResolvedValue({ success: true });
    useDocumentStore.getState().set('workarea', 'fbm1');
    useGlobalPreferenceStore.getState().set('model', 'fbm1');
  });

  test('makes the machine this tab’s machine without touching the document or first-run state', async () => {
    storage.set('selected-device', 'uuid-a');
    storage.set('poke-ip-addr', '192.168.1.23');

    await expect(commitEditorMachine(device)).resolves.toBe('done');

    expect(mockSelect).toHaveBeenCalledWith({ ...device, st_id: 0 }, { cancellable: true });
    expect(mockSetSelectedDevice).toHaveBeenCalledWith({ ...device, st_id: 0 });
    expect(mockSelect.mock.invocationCallOrder[0]).toBeLessThan(mockSetSelectedDevice.mock.invocationCallOrder[0]);
    expect(storage.get('selected-device')).toBe('uuid-b');
    expect(storage.get('poke-ip-addr')).toBe('192.168.1.23,192.168.1.34');
    expect(mockOpenMessage).toHaveBeenCalledWith(expect.objectContaining({ content: 'Connected to Classroom B' }));
    // the drawing keeps its work area; setup's own records stay as they were
    expect(useDocumentStore.getState().workarea).toBe('fbm1');
    expect(useGlobalPreferenceStore.getState().model).toBe('fbm1');
    expect(storage.get('printer-is-ready')).toBeUndefined();
    expect(storage.get('new-user')).toBeUndefined();
    expect(storage.get('setup-last-route')).toBeUndefined();
    // desktop: discovery is never moved
    expect(mockReconnect).not.toHaveBeenCalled();
  });

  test('a machine already known keeps one remembered address, and the list stays bounded', async () => {
    const twenty = Array.from({ length: 20 }, (_, i) => `10.0.0.${i + 1}`);

    storage.set('poke-ip-addr', [...twenty.slice(0, 5), '192.168.1.34', ...twenty.slice(5, 10)].join(', '));
    await commitEditorMachine(device);
    expect(
      storage
        .get('poke-ip-addr')
        .split(/[,;] ?/)
        .filter((ip: string) => ip === '192.168.1.34'),
    ).toHaveLength(1);

    storage.set('poke-ip-addr', twenty.join(','));
    await commitEditorMachine(device);
    expect(storage.get('poke-ip-addr').split(',')).toEqual([...twenty.slice(1), '192.168.1.34']);
  });

  test.each([
    ['camera preview', () => (mockPreviewState.isPreviewMode = true)],
    ['preview starting', () => (mockPreviewState.isStarting = true)],
    ['curve measuring', () => (mockCanvasState.mode = 3)],
  ])('busy while the editor uses the machine (%s): nothing is sent', async (_, setUp) => {
    setUp();
    await expect(commitEditorMachine(device)).resolves.toBe('busy');
    expect(mockYieldTo).not.toHaveBeenCalled();
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockSetSelectedDevice).not.toHaveBeenCalled();
  });

  test('cannot change targets during preview preparation or transfer', async () => {
    mockCanvasState.mode = CanvasMode.PathPreview;
    await expect(withCanvasLocked(() => commitEditorMachine(device))).resolves.toBe('busy');
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockSetSelectedDevice).not.toHaveBeenCalled();
  });

  test('refreshes the active preview when the picker footer connects a different machine', async () => {
    mockCanvasState.mode = CanvasMode.PathPreview;

    const canvas = eventEmitterFactory.createEventEmitter('canvas');
    const refresh = jest.fn();

    canvas.once('preview-machine-changed', refresh);
    await expect(commitEditorMachine(device)).resolves.toBe('done');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(mockCanvasState.mode).toBe(CanvasMode.PathPreview);
  });

  test('busy when a background task on the machine is not to be stopped', async () => {
    mockYieldTo.mockResolvedValue(false);
    await expect(commitEditorMachine(device)).resolves.toBe('busy');
    expect(mockSelect).not.toHaveBeenCalled();
  });

  test('changed when the machine is gone from discovery since the test', async () => {
    mockGetLatestDeviceInfo.mockReturnValue(null);
    await expect(commitEditorMachine(device)).resolves.toBe('changed');
    expect(mockSelect).not.toHaveBeenCalled();
  });

  test.each([
    ['changed', { success: false }],
    ['cancelled', { cancelled: true, success: false }],
  ])('%s when the connection fails or the wait is stopped: the former machine stays', async (status, result) => {
    storage.set('selected-device', 'uuid-a');
    mockSelect.mockResolvedValue(result);

    await expect(commitEditorMachine(device)).resolves.toBe(status);
    expect(mockSetSelectedDevice).not.toHaveBeenCalled();
    expect(storage.get('selected-device')).toBe('uuid-a');
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('a dialog gone meanwhile publishes nothing', async () => {
    await expect(commitEditorMachine(device, { isDisposed: () => true })).resolves.toBe('changed');
    expect(mockSetSelectedDevice).not.toHaveBeenCalled();
  });

  test('sets the delay table of a HEXA RF, and says nothing when the linking prompt already named the machine', async () => {
    const hexa = { ...device, model: 'fhx2rf' } as IDeviceInfo;

    mockGetLatestDeviceInfo.mockReturnValue(hexa);
    mockSelect.mockResolvedValue({ linkPromptShown: true, success: true });

    await commitEditorMachine(hexa);
    expect(mockSetDefaultDelayTable).toHaveBeenCalledWith(hexa);
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  describe('on web', () => {
    beforeEach(() => {
      mockIsWeb.mockReturnValue(true);
      // a tab following the remembered address, as a fresh one does
      restoreWebBackend({ pinned: null, remembered: { host: '192.168.1.23', port: '8000' } });
    });

    test('moves this tab to the machine and remembers it for new tabs, before connecting', async () => {
      mockSelect.mockImplementation(async () => {
        // the control connection is opened at the new address
        expect(getWebBackendEndpoint()).toEqual({ host: '192.168.1.34', port: '8000' });

        return { success: true };
      });

      await expect(commitEditorMachine(device)).resolves.toBe('done');
      expect(mockGetLatestDeviceInfo).not.toHaveBeenCalled();
      expect(mockReconnect).toHaveBeenCalledTimes(1);
      expect(mockPoke).toHaveBeenCalledWith('192.168.1.34');
      expect(localStorage.getItem('host')).toBe('192.168.1.34');
      expect(mockSetSelectedDevice).toHaveBeenCalledWith(device);
    });

    test('a failed switch puts the former address back, for this tab and for new ones', async () => {
      mockSelect.mockResolvedValue({ success: false });

      await expect(commitEditorMachine(device)).resolves.toBe('changed');
      expect(localStorage.getItem('host')).toBe('192.168.1.23');
      expect(getWebBackendEndpoint()).toEqual({ host: '192.168.1.23', port: '8000' });
      // discovery went to the new address and comes back
      expect(mockReconnect).toHaveBeenCalledTimes(2);
      expect(mockSetSelectedDevice).not.toHaveBeenCalled();
    });

    test('busy leaves the address alone', async () => {
      mockPreviewState.isPreviewMode = true;

      await expect(commitEditorMachine(device)).resolves.toBe('busy');
      expect(localStorage.getItem('host')).toBe('192.168.1.23');
      expect(mockReconnect).not.toHaveBeenCalled();
    });
  });
});

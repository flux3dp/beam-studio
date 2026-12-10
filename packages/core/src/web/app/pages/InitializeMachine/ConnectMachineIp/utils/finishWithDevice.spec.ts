import storage from '@core/implementations/storage';

const mockAlertConfigWrite = jest.fn();

jest.mock('@core/helpers/api/alert-config', () => ({
  write: (...args: any[]) => mockAlertConfigWrite(...args),
}));

const mockSelect = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  select: (...args: any[]) => mockSelect(...args),
}));

const mockPreferenceSet = jest.fn();

jest.mock('@core/app/stores/globalPreferenceStore', () => ({
  useGlobalPreferenceStore: { getState: () => ({ set: mockPreferenceSet }) },
}));

const mockDocumentSet = jest.fn();

jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: { getState: () => ({ set: mockDocumentSet, update: jest.fn() }) },
}));

jest.mock('@core/helpers/device/promark/promark-info', () => ({
  initPromarkInfo: jest.fn(),
}));

import { finishWithDevice } from './finishWithDevice';

const device = { ipaddr: '192.168.1.23', model: 'fbm2', serial: 'serial', uuid: 'uuid' } as any;

describe('test finishWithDevice', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    storage.clearAll();
  });

  test('marks the machine ready and drops the interrupted-setup offer', async () => {
    storage.set('setup-last-route', {
      connection: 'wifi',
      model: 'fbm2',
      route: '#/initialize/connect/connect-machine-ip?model=fbm2&via=wi-fi&wired=0',
    });

    await finishWithDevice(device);

    expect(storage.get('setup-last-route')).toBeUndefined();
    expect(storage.get('printer-is-ready')).toBe(true);
    expect(storage.get('new-user')).toBe(true);
    expect(storage.get('selected-device')).toBe('uuid');
    expect(storage.get('poke-ip-addr')).toBe('192.168.1.23');
    expect(mockPreferenceSet).toHaveBeenCalledWith('model', 'fbm2');
    expect(mockDocumentSet).toHaveBeenCalledWith('workarea', 'fbm2');
  });
});

/** @jest-environment jsdom */
const mockGet = jest.fn();
const mockSet = jest.fn();
const mockFlush = jest.fn();
const mockVersion = jest.fn();

jest.mock('@electron/remote', () => ({
  app: { getVersion: mockVersion },
  session: { defaultSession: { flushStorageData: mockFlush } },
}));
jest.mock('@core/implementations/storage', () => ({ get: mockGet, set: mockSet }));

const marker = 'beam-studio-v3-initialized';
const legacy = { 'font-convert': '1.0', 'path-engine': 'swiftray', workarea: 'fbm2' };

function launch(version = '3.0.0') {
  mockVersion.mockReturnValue(version);
  jest.isolateModules(() => {
    require('./V3-initialization');
  });
}

beforeEach(() => {
  window.localStorage.removeItem(marker);
  jest.resetAllMocks();
  mockGet.mockReturnValue(legacy);
});

afterEach(() => {
  window.localStorage.removeItem(marker);
  jest.restoreAllMocks();
});

test('upgrades only the text converter and leaves a later manual switch alone', () => {
  launch();
  expect(mockGet).toHaveBeenCalledWith('beambox-preference', false);
  expect(mockSet).toHaveBeenCalledWith('beambox-preference', { ...legacy, 'font-convert': '2.0' });
  expect(window.localStorage.getItem(marker)).toBe('true');

  launch();
  launch('3.1.0');
  expect(mockSet).toHaveBeenCalledTimes(1);
  expect(mockFlush).toHaveBeenCalledTimes(1);
});

test.each([undefined, {}, { 'font-convert': '2.0' }])(
  'leaves a default profile %j and later 1.0 choice alone',
  (value) => {
    mockGet.mockReturnValueOnce(value);
    launch('3.0.1');
    expect(window.localStorage.getItem(marker)).toBe('true');
    launch('3.0.1');
    expect(mockSet).not.toHaveBeenCalled();
  },
);

test('leaves earlier versions eligible for the first v3 launch', () => {
  launch('2.7.5-alpha');
  expect(mockSet).not.toHaveBeenCalled();
  expect(window.localStorage.getItem(marker)).toBeNull();
});

test('retries when preferences could not be saved', () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockSet.mockImplementationOnce(() => {
    throw new Error('Unable to write preferences');
  });

  launch();
  expect(window.localStorage.getItem(marker)).toBe('pending');
  launch();
  expect(mockSet).toHaveBeenCalledTimes(2);
  expect(window.localStorage.getItem(marker)).toBe('true');
});

test('keeps the current preference when localStorage is unavailable', () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new Error('Storage unavailable');
  });

  launch();
  expect(mockSet).not.toHaveBeenCalled();
  expect(window.localStorage.getItem(marker)).toBeNull();
  launch();
  expect(window.localStorage.getItem(marker)).toBe('true');
});

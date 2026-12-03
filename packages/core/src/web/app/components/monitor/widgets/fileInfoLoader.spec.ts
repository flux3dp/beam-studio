const mockFileInfo = jest.fn();

jest.mock('@core/helpers/device-master', () => ({
  fileInfo: (...args: any[]) => mockFileInfo(...args),
}));

import { loadFileInfo } from './fileInfoLoader';

const flush = () => new Promise((resolve) => jest.requireActual('timers').setImmediate(resolve));

describe('test fileInfoLoader', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('asks for one file at a time, in order', async () => {
    const pending: Array<(value: any) => void> = [];

    mockFileInfo.mockImplementation(() => new Promise((resolve) => pending.push(resolve)));

    const loaded: string[] = [];

    loadFileInfo('SD', 'a.fc', (info) => loaded.push(info[0]));
    loadFileInfo('SD', 'b.fc', (info) => loaded.push(info[0]));
    loadFileInfo('SD', 'c.fc', (info) => loaded.push(info[0]));
    await flush();
    expect(mockFileInfo).toHaveBeenCalledTimes(1);
    expect(mockFileInfo).toHaveBeenLastCalledWith('SD', 'a.fc');

    pending.shift()!(['a.fc']);
    await flush();
    expect(mockFileInfo).toHaveBeenCalledTimes(2);
    expect(mockFileInfo).toHaveBeenLastCalledWith('SD', 'b.fc');

    pending.shift()!(['b.fc']);
    await flush();
    pending.shift()!(['c.fc']);
    await flush();
    expect(loaded).toEqual(['a.fc', 'b.fc', 'c.fc']);
  });

  test('a cancelled file is skipped, and a late answer is not delivered', async () => {
    const pending: Array<(value: any) => void> = [];

    mockFileInfo.mockImplementation(() => new Promise((resolve) => pending.push(resolve)));

    const onA = jest.fn();
    const onB = jest.fn();
    const onC = jest.fn();
    const cancelA = loadFileInfo('SD', 'a.fc', onA);
    const cancelB = loadFileInfo('SD', 'b.fc', onB);

    loadFileInfo('SD', 'c.fc', onC);
    await flush();
    cancelA();
    cancelB();
    pending.shift()!(['a.fc']);
    await flush();
    expect(mockFileInfo).toHaveBeenCalledTimes(2);
    expect(mockFileInfo).toHaveBeenLastCalledWith('SD', 'c.fc');
    pending.shift()!(['c.fc']);
    await flush();
    expect(onA).not.toHaveBeenCalled();
    expect(onB).not.toHaveBeenCalled();
    expect(onC).toHaveBeenCalledWith(['c.fc']);
  });

  test('a failed request is tried once more a moment later', async () => {
    jest.useFakeTimers();
    mockFileInfo.mockRejectedValueOnce(new Error('reconnecting')).mockResolvedValueOnce(['a.fc']);

    const onLoaded = jest.fn();

    loadFileInfo('SD', 'a.fc', onLoaded);
    await flush();
    expect(mockFileInfo).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(2000);
    expect(mockFileInfo).toHaveBeenCalledTimes(2);
    expect(onLoaded).toHaveBeenCalledWith(['a.fc']);
  });
});

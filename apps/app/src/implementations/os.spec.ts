import childProcess from 'child_process';

import desktop from './os';

const mockExecFile = jest.fn();

jest.mock('child_process', () => ({
  exec: jest.fn(),
  execFile: Object.assign(jest.fn(), {
    [jest.requireActual('util').promisify.custom]: (...args: unknown[]) => mockExecFile(...args),
  }),
  execSync: jest.fn(),
}));
jest.mock('os', () => ({
  cpus: () => [{ model: 'Test CPU' }, { model: 'Test CPU' }],
  freemem: () => 2 ** 30,
  release: () => '24.3.0',
  totalmem: () => 2 ** 33,
  type: () => 'Darwin',
  version: () => 'Node OS version',
}));

const mockPlatform = (platform: NodeJS.Platform, getSystemVersion?: () => string) => {
  const host = {
    ...process,
    env: { SystemRoot: 'D:\\Windows' },
    platform,
    ...(getSystemVersion ? { getSystemVersion } : {}),
  };

  jest.replaceProperty(global, 'process', host);
};

const hardware = {
  cpu: 'Test CPU',
  freeMemoryBytes: 2 ** 30,
  logicalCores: 2,
  totalMemoryBytes: 2 ** 33,
};

describe('desktop manual report diagnostics', () => {
  beforeEach(() => {
    // Ignore the separate machine-id cache warmup at module load.
    jest.clearAllMocks();
    mockPlatform('win32');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    expect(childProcess.exec).not.toHaveBeenCalled();
    expect(childProcess.execSync).not.toHaveBeenCalled();
  });

  it.each(['darwin', 'linux'] as const)('does not start any probes on %s', async (platform) => {
    mockPlatform(platform);

    await expect(desktop.diagnostics!()).resolves.toEqual({
      ...hardware,
      antivirus: undefined,
      osVersion: 'Node OS version',
    });
    expect(mockExecFile).not.toHaveBeenCalled();
  });

  it('prefers the Electron product version to the kernel version', async () => {
    mockPlatform('darwin', () => '15.3.1');
    await expect(desktop.diagnostics!()).resolves.toMatchObject({ osVersion: '15.3.1' });
    expect(desktop.release()).toBe('24.3.0');
  });

  it('collects only distinct registered Windows product names with a bounded query', async () => {
    mockExecFile.mockResolvedValueOnce({ stdout: ' Defender \r\n\r\n測試防護\r\nDefender\r\n' });

    await expect(desktop.diagnostics!()).resolves.toMatchObject({
      ...hardware,
      antivirus: ['Defender', '測試防護'],
    });
    expect(mockExecFile).toHaveBeenCalledTimes(1);
    expect(mockExecFile).toHaveBeenCalledWith(
      'D:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        expect.stringMatching(
          /Get-CimInstance .*root\/SecurityCenter2 .*AntiVirusProduct .*ExpandProperty displayName$/,
        ),
      ],
      { maxBuffer: 16384, timeout: 2500, windowsHide: true },
    );
  });

  it('skips the query when the Windows system root is unavailable', async () => {
    delete process.env.SystemRoot;
    await expect(desktop.diagnostics!()).resolves.toMatchObject({ ...hardware, antivirus: undefined });
    expect(mockExecFile).not.toHaveBeenCalled();
  });

  it.each(['access denied', 'timeout'])('preserves hardware when the Windows query fails with %s', async (reason) => {
    mockExecFile.mockRejectedValueOnce(new Error(reason));

    await expect(desktop.diagnostics!()).resolves.toMatchObject({ ...hardware, antivirus: undefined });
    expect(mockExecFile).toHaveBeenCalledTimes(1);
  });
});

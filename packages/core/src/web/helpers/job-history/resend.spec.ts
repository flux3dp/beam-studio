import DeviceConstants from '@core/app/constants/device-constants';
import { DeviceOperationEvents } from '@core/app/constants/deviceEvents';
import { defaultField, defaultGalvoParameters } from '@core/app/constants/promark-constants';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { makeRecord } from './__fixtures__/makeRecord';
import { createMemoryBackend } from './backend';

let mockUuid = 0;

jest.mock('uuid', () => ({ v4: () => `uuid-${++mockUuid}` }));

const mockGetAvailableDevices = jest.fn();
const mockSelect = jest.fn();
const mockGetReport = jest.fn();
const mockQuit = jest.fn();
const mockStop = jest.fn();
const mockGo = jest.fn();
const mockSetOriginX = jest.fn();
const mockSetOriginY = jest.fn();
let mockConnection: { control: object; info: IDeviceInfo };

jest.mock('@core/helpers/device-master', () => ({
  get currentDevice() {
    return mockConnection;
  },
  getAvailableDevices: () => mockGetAvailableDevices(),
  getReport: () => mockGetReport(),
  go: (...args: unknown[]) => mockGo(...args),
  quit: () => mockQuit(),
  select: (...args: unknown[]) => mockSelect(...args),
  setOriginX: (...args: unknown[]) => mockSetOriginX(...args),
  setOriginY: (...args: unknown[]) => mockSetOriginY(...args),
  stop: () => mockStop(),
}));

const mockCheckBlockedSerial = jest.fn();

jest.mock('@core/helpers/device/checkBlockedSerial', () => ({
  checkBlockedSerial: (...args: unknown[]) => mockCheckBlockedSerial(...args),
}));

const mockSetJobRunInfo = jest.fn();

jest.mock('@core/helpers/device/jobRunInfo', () => ({
  setJobRunInfo: (...args: unknown[]) => mockSetJobRunInfo(...args),
}));

const mockBeginMaintenanceRun = jest.fn();

jest.mock('@core/helpers/maintenance/runTracker', () => ({
  beginRun: (...args: unknown[]) => mockBeginMaintenanceRun(...args),
}));

const mockGetJobLens = jest.fn();
const mockApplyLensProfile = jest.fn();

jest.mock('@core/helpers/device/promark/apply-lens-profile', () => ({
  applyLensProfile: (...args: unknown[]) => mockApplyLensProfile(...args),
  getJobLens: (...args: unknown[]) => mockGetJobLens(...args),
}));

const mockMeetRequirement = jest.fn();

jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: mockMeetRequirement }));

const mockStartObserving = jest.fn();

jest.mock('./observer', () => ({ startObserving: (...args: unknown[]) => mockStartObserving(...args) }));

const mockVerifyAsset = jest.fn();

jest.mock('./assets', () => ({
  readThumbnail: jest.fn(),
  toAssetWrite: jest.fn(),
  verifyAsset: (...args: unknown[]) => mockVerifyAsset(...args),
}));

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: jest.fn() },
  MessageLevel: { WARNING: 'WARNING' },
}));

import { tryLaunch } from './locks';
import { getPointers, getRecord, listRecords, putRecord, setJobHistoryBackend } from './repository';
import { findTargetDevice, launchResend, preflightResend } from './resend';
import type { JobRecord } from './types';

const { ABORTED, COMPLETED, IDLE, RUNNING } = DeviceConstants.status;

const benchB = {
  model: 'fbb2',
  name: 'Bench B',
  serial: 'FAKESERIAL01',
  st_id: IDLE,
  uuid: 'fake-uuid-01',
  version: '6.0.0',
} as unknown as IDeviceInfo;
const savedBytes = new Blob(['saved job bytes'], { type: 'application/fcode' });

const saveJob = async (overrides: Partial<JobRecord> = {}): Promise<JobRecord> => {
  const record = makeRecord({ id: 'HOST-coaster', ...overrides });

  await putRecord(record, {
    assets: record.blob ? [{ blob: savedBytes, ref: record.blob }] : [],
    pointer: true,
  });

  return record;
};

describe('resend', () => {
  const jobStarted = jest.fn();
  const deviceEvents = eventEmitterFactory.createEventEmitter('device');

  beforeAll(() => deviceEvents.on(DeviceOperationEvents.JobStarted, jobStarted));
  afterAll(() => {
    deviceEvents.off(DeviceOperationEvents.JobStarted, jobStarted);
    setJobHistoryBackend(undefined);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockUuid = 0;
    setJobHistoryBackend(createMemoryBackend());
    useGlobalPreferenceStore.setState({ work_manager_max_files: 30 });
    mockConnection = { control: {}, info: { ...benchB } };
    mockGetAvailableDevices.mockReturnValue([{ ...benchB }]);
    mockCheckBlockedSerial.mockResolvedValue(true);
    mockSelect.mockResolvedValue({ success: true });
    mockGetReport.mockResolvedValue({ st_id: IDLE });
    mockGo.mockResolvedValue(null);
    mockVerifyAsset.mockResolvedValue(true);
    mockMeetRequirement.mockReturnValue(false);
  });

  describe('before Start: no machine command', () => {
    test('targets the original physical machine, never a namesake', async () => {
      const record = await saveJob();
      const namesake = { ...benchB, serial: 'FAKESERIAL99', uuid: 'fake-uuid-99' };

      expect(findTargetDevice(record, [namesake])).toBeNull();
      expect(preflightResend(record, [namesake])).toEqual({ kind: 'offline' });
      expect(preflightResend(record, [namesake, benchB])).toBeNull();
    });

    test('blocks a changed setup, a busy machine and a job without replayable bytes', async () => {
      const record = await saveJob();

      expect(preflightResend(record, [{ ...benchB, version: '6.1.0' }])).toEqual({ kind: 'setup' });
      expect(preflightResend(record, [{ ...benchB, model: 'fbm2' } as IDeviceInfo])).toEqual({ kind: 'setup' });
      expect(preflightResend(record, [{ ...benchB, st_id: RUNNING }])).toEqual({ kind: 'busy' });
      expect(preflightResend(record, [{ ...benchB, st_id: COMPLETED }])).toBeNull();
      expect(
        preflightResend(
          makeRecord({ blob: undefined, kind: 'machine-file', replay: { available: false, reason: 'machine-file' } }),
          [benchB],
        ),
      ).toEqual({ kind: 'unavailable', reason: 'machine-file' });
      expect(mockSelect).not.toHaveBeenCalled();
    });
  });

  test('sends the saved bytes once and records a new run linked to the chosen one', async () => {
    const record = await saveJob({ requirements: { firmware: '6.0.0', model: 'fbb2', variableText: true } });
    const onProgress = jest.fn();

    const result = await launchResend(record.id, { onProgress });

    expect(result).toEqual({ device: benchB, ok: true, runId: expect.stringMatching(/-uuid-1$/) });
    expect(mockGo).toHaveBeenCalledTimes(1);
    expect(mockGo).toHaveBeenCalledWith(
      savedBytes,
      expect.any(Function),
      record.estimate,
      undefined,
      expect.any(Function),
    );
    mockGo.mock.calls[0][1]({ step: 1, total: 4 });
    expect(onProgress).toHaveBeenCalledWith(25);

    const run = (await getRecord((result as { runId: string }).runId))!;

    expect(run).toMatchObject({
      blob: record.blob,
      groupKey: record.groupKey,
      name: record.name,
      origin: 'resend',
      parentRunId: record.id,
      requirements: { variableText: true },
      staged: false,
    });
    // the chosen run is left as it was
    expect(await getRecord(record.id)).toEqual(record);
    expect(mockSetJobRunInfo).toHaveBeenCalledWith('fake-uuid-01', {
      fileName: 'Coaster.beam',
      startedAt: expect.any(Number),
    });
    expect(jobStarted).toHaveBeenCalledWith(benchB);
    // the maintenance usage counter counts it like any other accepted start
    expect(mockBeginMaintenanceRun).toHaveBeenCalledTimes(1);
    expect(mockBeginMaintenanceRun).toHaveBeenCalledWith(benchB);
    expect(mockStartObserving).toHaveBeenCalledWith(run, expect.any(Function));
    expect(mockStop).not.toHaveBeenCalled();
  });

  test('a finished job on the machine goes back to idle by the permitted quit before sending', async () => {
    const record = await saveJob();

    mockGetReport.mockResolvedValueOnce({ st_id: ABORTED }).mockResolvedValueOnce({ st_id: IDLE });

    expect((await launchResend(record.id)).ok).toBe(true);
    expect(mockQuit).toHaveBeenCalledTimes(1);
    expect(mockQuit.mock.invocationCallOrder[0]).toBeLessThan(mockGo.mock.invocationCallOrder[0]);
  });

  test('a busy machine is never stopped, quit or sent to', async () => {
    const record = await saveJob();

    mockGetReport.mockResolvedValue({ st_id: RUNNING });

    expect(await launchResend(record.id)).toEqual({ block: { kind: 'busy' }, ok: false });
    expect(mockGo).not.toHaveBeenCalled();
    expect(mockQuit).not.toHaveBeenCalled();
    expect(mockStop).not.toHaveBeenCalled();
    expect(await listRecords()).toHaveLength(1);
  });

  test('a job that starts during the digest check prevents setup and sending', async () => {
    const record = await saveJob();

    mockMeetRequirement.mockReturnValue(true);
    mockVerifyAsset.mockImplementationOnce(async () => {
      mockGetReport.mockResolvedValue({ st_id: RUNNING });

      return true;
    });

    await expect(launchResend(record.id)).resolves.toEqual({ block: { kind: 'busy' }, ok: false });
    expect(mockGo).not.toHaveBeenCalled();
    expect(mockSetOriginX).not.toHaveBeenCalled();
    expect(await listRecords()).toEqual([record]);
  });

  test.each([
    ['busy', 'busy'],
    ['timeout', 'offline'],
    ['connection', 'offline'],
    ['control', 'offline'],
    ['serial', 'offline'],
    ['uuid', 'offline'],
    ['version', 'setup'],
    ['model', 'setup'],
  ])('a late %s change discards the private record before upload', async (change, kind) => {
    const record = await saveJob();

    mockGetReport.mockResolvedValueOnce({ st_id: IDLE }).mockImplementationOnce(async () => {
      expect(await listRecords()).toContainEqual(expect.objectContaining({ staged: true }));

      if (change === 'timeout') throw { error: 'TIMEOUT' };

      if (change === 'connection') mockConnection = { ...mockConnection };

      if (change === 'control') mockConnection.control = {};

      if (change === 'serial') mockConnection.info.serial = 'other';

      if (change === 'uuid') mockConnection.info.uuid = 'other';

      if (change === 'version') mockConnection.info.version = '6.1.0';

      if (change === 'model') mockConnection.info.model = 'fbm2';

      return { st_id: change === 'busy' ? RUNNING : IDLE };
    });

    await expect(launchResend(record.id)).resolves.toEqual({ block: { kind }, ok: false });
    expect(mockGetReport).toHaveBeenCalledTimes(2);
    expect(mockGo).not.toHaveBeenCalled();
    expect(mockBeginMaintenanceRun).not.toHaveBeenCalled();
    expect(jobStarted).not.toHaveBeenCalled();
    expect(await listRecords()).toEqual([record]);
    expect(await getPointers()).toEqual({ [benchB.serial]: record.id });
  });

  test('a control replacement while setting X cancels Y and upload', async () => {
    const record = await saveJob();

    mockMeetRequirement.mockReturnValue(true);
    mockSetOriginX.mockImplementationOnce(async () => {
      mockConnection.control = {};
    });
    await expect(launchResend(record.id)).resolves.toEqual({ block: { kind: 'offline' }, ok: false });
    expect(mockSetOriginY).not.toHaveBeenCalled();
    expect(mockGo).not.toHaveBeenCalled();
  });

  test('resend shares the launch lock with the other entry points even for an old UUID-only receipt', async () => {
    const record = await saveJob({ machine: { ...benchB, serial: '' } });

    await tryLaunch(benchB, async () => {
      await expect(launchResend(record.id)).resolves.toEqual({ block: { kind: 'busy' }, ok: false });
    });
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockGo).not.toHaveBeenCalled();
  });

  test('two Starts at once send one copy', async () => {
    const record = await saveJob();
    let finishUpload!: () => void;

    mockGo.mockImplementationOnce(() => new Promise<void>((resolve) => (finishUpload = resolve)));

    const first = launchResend(record.id);
    const second = await launchResend(record.id);

    expect(second).toEqual({ block: { kind: 'busy' }, ok: false });

    await new Promise((resolve) => setTimeout(resolve, 0));
    finishUpload();
    expect((await first).ok).toBe(true);
    expect(mockGo).toHaveBeenCalledTimes(1);
  });

  test('bytes that do not match their digest are never sent', async () => {
    const record = await saveJob();

    mockVerifyAsset.mockResolvedValue(false);

    expect(await launchResend(record.id)).toEqual({ block: { kind: 'unavailable', reason: 'integrity' }, ok: false });
    expect(mockGo).not.toHaveBeenCalled();
  });

  test('a job deleted meanwhile (here or in another tab) is not started', async () => {
    expect(await launchResend('HOST-gone')).toEqual({ block: { kind: 'missing' }, ok: false });
    expect(mockSelect).not.toHaveBeenCalled();
  });

  test('offline, a blocked serial or a cancelled connection send nothing', async () => {
    const record = await saveJob();

    mockGetAvailableDevices.mockReturnValueOnce([]);
    expect(await launchResend(record.id)).toEqual({ block: { kind: 'offline' }, ok: false });

    mockCheckBlockedSerial.mockResolvedValueOnce(false);
    expect(await launchResend(record.id)).toEqual({ block: { kind: 'cancelled' }, ok: false });

    mockSelect.mockResolvedValueOnce({ success: false });
    expect(await launchResend(record.id)).toEqual({ block: { kind: 'offline' }, ok: false });

    mockGetReport.mockRejectedValueOnce({ error: 'TIMEOUT' });
    expect(await launchResend(record.id)).toEqual({ block: { kind: 'offline' }, ok: false });
    expect(mockGo).not.toHaveBeenCalled();
  });

  test('a refused start leaves no new row; a lost answer leaves an unknown one', async () => {
    const record = await saveJob();

    mockGo.mockRejectedValueOnce({ error: ['START_FAILED'], status: 'error' });
    expect(await launchResend(record.id)).toEqual({
      block: { error: { error: ['START_FAILED'], status: 'error' }, kind: 'failed' },
      ok: false,
    });
    expect(await listRecords()).toHaveLength(1);

    mockGo.mockRejectedValueOnce({ error: 'TIMEOUT', status: 'error', text: 'TIMEOUT' });
    expect(await launchResend(record.id)).toEqual({ block: { kind: 'unknown' }, ok: false });

    const unknown = (await listRecords()).find(({ id }) => id !== record.id)!;

    expect(unknown).toMatchObject({
      parentRunId: record.id,
      status: 'disconnected',
      unknownReason: 'ambiguous-dispatch',
    });
    expect(jobStarted).not.toHaveBeenCalled();
    expect(mockBeginMaintenanceRun).not.toHaveBeenCalled();
  });

  test('keeps the origin reset of an ordinary start', async () => {
    const record = await saveJob();

    mockMeetRequirement.mockImplementation((requirement: string) => requirement === 'RELOCATE_ORIGIN');
    await launchResend(record.id);

    expect(mockSetOriginX).toHaveBeenCalledWith(0);
    expect(mockSetOriginY).toHaveBeenCalledWith(0);
    expect(mockSetOriginY.mock.invocationCallOrder[0]).toBeLessThan(mockGo.mock.invocationCallOrder[0]);
  });

  describe('Promark', () => {
    const promark = { ...benchB, model: 'fpm1' } as IDeviceInfo;
    const lens = { field: defaultField, galvoParameters: defaultGalvoParameters, worksize: 110 };
    const lensKey = { innerEngraving: false, workarea: 110 };

    beforeEach(() => {
      mockConnection.info = { ...promark };
      mockGetAvailableDevices.mockReturnValue([{ ...promark }]);
    });

    test.each([
      [{ serial: 'FAKESERIAL99' }, 'offline'],
      [{ uuid: 'fake-uuid-99' }, 'offline'],
      [{ version: '6.1.0' }, 'setup'],
      [{ model: 'fbb2' }, 'setup'],
    ] as const)('blocks a refresh of %j during selection', async (change, kind) => {
      const record = await saveJob({ requirements: { firmware: '6.0.0', lens, lensKey, model: 'fpm1' } });

      mockGetJobLens.mockReturnValue(lens);
      mockSelect.mockImplementationOnce(async (info: IDeviceInfo) => {
        Object.assign(info, change);

        return { success: true };
      });

      await expect(launchResend(record.id)).resolves.toEqual({ block: { kind }, ok: false });
      expect(mockGetReport).not.toHaveBeenCalled();
      expect(mockApplyLensProfile).not.toHaveBeenCalled();
      expect(mockGo).not.toHaveBeenCalled();
      expect(await listRecords()).toEqual([record]);
    });

    test('a lens change after staging blocks the upload', async () => {
      const record = await saveJob({ requirements: { firmware: '6.0.0', lens, lensKey, model: 'fpm1' } });

      mockGetJobLens.mockReturnValue(lens);
      mockApplyLensProfile.mockResolvedValue(true);
      mockGetReport.mockResolvedValueOnce({ st_id: IDLE }).mockImplementationOnce(async () => {
        mockGetJobLens.mockReturnValue({ ...lens, worksize: 220 });

        return { st_id: IDLE };
      });

      await expect(launchResend(record.id)).resolves.toEqual({ block: { kind: 'setup' }, ok: false });
      expect(mockGo).not.toHaveBeenCalled();
      expect(await listRecords()).toEqual([record]);
    });

    test('starts with the verified lens it ran with', async () => {
      const record = await saveJob({ requirements: { firmware: '6.0.0', lens, lensKey, model: 'fpm1' } });

      mockGetJobLens.mockReturnValue(lens);
      mockApplyLensProfile.mockResolvedValue(true);

      expect((await launchResend(record.id)).ok).toBe(true);
      expect(mockApplyLensProfile).toHaveBeenCalledWith(expect.anything(), promark, { key: lensKey });
      expect(mockGo).toHaveBeenCalledWith(
        savedBytes,
        expect.any(Function),
        record.estimate,
        lens,
        expect.any(Function),
      );
    });

    test('a lens that changed since blocks Start as a changed setup', async () => {
      const record = await saveJob({ requirements: { firmware: '6.0.0', lens, lensKey, model: 'fpm1' } });

      mockGetJobLens.mockReturnValue({ ...lens, worksize: 220 });

      expect(preflightResend(record, [promark])).toEqual({ kind: 'setup' });
      expect(await launchResend(record.id)).toEqual({ block: { kind: 'setup' }, ok: false });
      expect(mockGo).not.toHaveBeenCalled();
    });
  });
});

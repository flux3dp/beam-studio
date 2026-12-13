import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { makeRecord } from './__fixtures__/makeRecord';
import { createMemoryBackend } from './backend';

let mockUuid = 0;

jest.mock('uuid', () => ({ v4: () => `uuid-${++mockUuid}` }));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { WARNING: 'WARNING' },
}));

const mockStartObserving = jest.fn();

jest.mock('./observer', () => ({
  startObserving: (...args: unknown[]) => mockStartObserving(...args),
}));

const mockReadThumbnail = jest.fn();

jest.mock('./assets', () => ({
  readThumbnail: (...args: unknown[]) => mockReadThumbnail(...args),
  toAssetWrite: async (blob: Blob) => ({
    blob,
    ref: { digest: `sha-${blob.size}-${blob.type}`, size: blob.size, type: blob.type },
  }),
}));

import { isLostAnswer, resetCaptureReports, stageDispatch } from './capture';
import { isObservedHere } from './observedRuns';
import { stageMachineFileStart, stagePreviewTaskSend, stageRestart } from './dashboardCapture';
import { getAsset, getPointers, listRecords, putRecord, setJobHistoryBackend } from './repository';

const device = {
  ipaddr: '192.168.1.23',
  model: 'fbb2',
  name: 'Bench B',
  password: true,
  plaintext_password: 'secret',
  serial: 'FAKESERIAL01',
  source: 'lan',
  st_id: 0,
  uuid: 'fake-uuid-01',
  version: '6.0.0',
} as unknown as IDeviceInfo;

const jobBytes = new Blob(['final bytes'], { type: 'application/fcode' });
const thumbnail = new Blob(['png'], { type: 'image/png' });

describe('stageDispatch', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUuid = 0;
    resetCaptureReports();
    setJobHistoryBackend(createMemoryBackend());
    useGlobalPreferenceStore.setState({ work_manager_max_files: 30 });
    mockReadThumbnail.mockResolvedValue(thumbnail);
  });

  afterAll(() => setJobHistoryBackend(undefined));

  const candidate = {
    bytes: jobBytes,
    device,
    estimate: 405,
    kind: 'job' as const,
    layers: [{ color: '#333333', name: 'Engrave' }],
    name: 'Coaster.beam',
    origin: 'go' as const,
    sourceKey: 'file:/fake/Coaster.beam',
    thumbnail: 'blob:thumbnail',
  };

  test('stages privately before dispatch, then publishes on acceptance and follows the run', async () => {
    const handle = await stageDispatch(candidate);
    const [staged] = await listRecords();

    expect(handle.id).toMatch(/^[A-Z0-9]{4}-uuid-1$/);
    expect(staged).toMatchObject({ staged: true, status: 'sending' });
    expect(staged.sentAt).toBeUndefined();
    expect(await getPointers()).toEqual({});

    const published = await handle.accept();
    const [record] = await listRecords();

    expect(record).toMatchObject({
      blob: { digest: `sha-${jobBytes.size}-application/fcode`, size: jobBytes.size },
      estimate: 405,
      groupKey: 'file:/fake/Coaster.beam',
      kind: 'job',
      layers: [{ color: '#333333', name: 'Engrave' }],
      name: 'Coaster.beam',
      origin: 'go',
      replay: { available: true },
      requirements: { firmware: '6.0.0', model: 'fbb2' },
      staged: false,
      status: 'sending',
      thumbnail: { type: 'image/png' },
    });
    expect(record.sentAt).toBeGreaterThanOrEqual(record.attemptedAt);
    // an allowlist of machine fields: no password, no address
    expect(record.machine).toEqual({
      model: 'fbb2',
      name: 'Bench B',
      serial: 'FAKESERIAL01',
      source: 'lan',
      uuid: 'fake-uuid-01',
      version: '6.0.0',
    });
    expect(await getAsset(record.blob!.digest)).toBe(jobBytes);
    expect(await getPointers()).toEqual({ FAKESERIAL01: record.id });
    expect(mockStartObserving).toHaveBeenCalledWith(published, expect.any(Function));
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('a known refusal before acceptance leaves no row', async () => {
    const handle = await stageDispatch(candidate);

    // while it is in flight, this tab's own reads never take it for an orphan
    expect(isObservedHere(handle.id!)).toBe(true);

    expect(await handle.fail(Object.assign(new Error('refused'), { error: ['LENS_REJECTED'] }))).toBe('rejected');
    expect(isObservedHere(handle.id!)).toBe(false);
    expect(await listRecords()).toEqual([]);
    expect(await getPointers()).toEqual({});
    expect(mockStartObserving).not.toHaveBeenCalled();
  });

  test('a lost answer keeps the attempt as Outcome unknown, with no invented sent time', async () => {
    const handle = await stageDispatch(candidate);

    expect(await handle.fail({ error: 'TIMEOUT', status: 'error', text: 'TIMEOUT' })).toBe('ambiguous');

    const [record] = await listRecords();

    expect(record).toMatchObject({ staged: false, status: 'disconnected', unknownReason: 'ambiguous-dispatch' });
    expect(record.sentAt).toBeUndefined();
    expect(record.replay.available).toBe(true);
    expect(await getPointers()).toEqual({ FAKESERIAL01: record.id });
  });

  test('settles once: a second accept or fail changes nothing', async () => {
    const handle = await stageDispatch(candidate);

    await handle.accept();
    await handle.fail({ error: 'TIMEOUT' });

    expect((await listRecords())[0].status).toBe('sending');
    expect(mockStartObserving).toHaveBeenCalledTimes(1);
  });

  test('with history off, keeps nothing at all', async () => {
    useGlobalPreferenceStore.setState({ work_manager_max_files: 0 });

    const handle = await stageDispatch(candidate);

    expect(handle.id).toBeNull();
    await handle.accept();
    expect(await listRecords()).toEqual([]);
    expect(await getPointers()).toEqual({});
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  test('when the files cannot be written, keeps a receipt without them and says so once', async () => {
    setJobHistoryBackend(
      createMemoryBackend({ rejectPut: (store) => (store === 'assets' ? new Error('QuotaExceededError') : null) }),
    );

    const handle = await stageDispatch(candidate);

    await handle.accept();

    const [record] = await listRecords();

    expect(record).toMatchObject({
      blob: undefined,
      replay: { available: false, reason: 'storage' },
      thumbnail: undefined,
    });
    expect(record.name).toBe('Coaster.beam');
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(mockOpenMessage).toHaveBeenCalledWith(
      expect.objectContaining({ content: 'Couldn’t save this job to history.' }),
    );
  });

  test('without a durable store, the send goes on and the failure is said once per session', async () => {
    setJobHistoryBackend(null);

    const first = await stageDispatch(candidate);
    const second = await stageDispatch(candidate);

    await first.accept();
    await second.accept();
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    expect(await second.fail({ error: 'TIMEOUT' })).toBe('ambiguous');
  });

  test('variable text: the placeholder thumbnail is not kept as if it showed the sent values', async () => {
    const handle = await stageDispatch({ ...candidate, variableText: true });

    await handle.accept();

    const [record] = await listRecords();

    expect(mockReadThumbnail).not.toHaveBeenCalled();
    expect(record.thumbnail).toBeUndefined();
    expect(record.requirements.variableText).toBe(true);
    expect(record.replay.available).toBe(true);
  });

  test('a resend reuses the saved files and links to the run it repeats', async () => {
    const parent = makeRecord({
      id: 'HOST-parent',
      sourceKey: undefined,
      thumbnail: { digest: 't', size: 1, type: '' },
    });

    await putRecord(parent);

    const handle = await stageDispatch({
      bytes: parent.blob,
      device,
      kind: 'job',
      name: parent.name,
      origin: 'resend',
      parent,
      thumbnail: parent.thumbnail,
    });

    await handle.accept();

    const run = (await listRecords()).find(({ id }) => id !== 'HOST-parent')!;

    expect(run).toMatchObject({
      blob: parent.blob,
      groupKey: 'HOST-parent',
      origin: 'resend',
      parentRunId: 'HOST-parent',
      thumbnail: parent.thumbnail,
    });
    expect(mockReadThumbnail).not.toHaveBeenCalled();
  });
});

describe('what the Dashboard records', () => {
  const task = {
    fcodeBlob: jobBytes,
    fileName: 'Class badge',
    jobSource: {
      kind: 'job' as const,
      layers: [{ color: '#ff0000', name: 'Outline' }],
      sourceKey: 'file:/fake/badge.beam',
    },
    metadata: {} as any,
    taskImageURL: 'blob:task',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    resetCaptureReports();
    setJobHistoryBackend(createMemoryBackend());
    useGlobalPreferenceStore.setState({ work_manager_max_files: 30 });
    mockReadThumbnail.mockResolvedValue(thumbnail);
  });

  test('a job prepared by Go keeps its layers and source; a cached one is a Dashboard start', async () => {
    await (await stagePreviewTaskSend(device, task, { taskBlob: jobBytes, taskTime: 60 })).accept();
    await (
      await stagePreviewTaskSend(device, { ...task, jobSource: undefined }, { taskBlob: jobBytes, taskTime: 60 })
    ).accept();

    const records = await listRecords();

    expect(records.map(({ origin }) => origin).sort()).toEqual(['go', 'monitor']);
    expect(records.find(({ origin }) => origin === 'go')).toMatchObject({
      layers: [{ color: '#ff0000', name: 'Outline' }],
      sourceKey: 'file:/fake/badge.beam',
    });
  });

  test('the bytes recorded are the ones uploaded, baked variable text included', async () => {
    const baked = new Blob(['vt', 'final bytes'], { type: 'application/fcode' });

    await (await stagePreviewTaskSend(device, task, { taskBlob: baked, taskTime: 64 })).accept();

    const [record] = await listRecords();

    expect(await getAsset(record.blob!.digest)).toBe(baked);
    expect(record).toMatchObject({ estimate: 64, requirements: { variableText: true } });
  });

  test.each([
    ['a remaining path', { jobSource: { kind: 'remaining-path' as const } }, 'remaining-path'],
    ['curve engraving', { metadata: { '3D_CURVE_TASK': '1' } }, 'curve'],
    ['a cache entry missing its source', { jobSource: undefined }, 'rotary'],
    ['a rotary job', { jobSource: { kind: 'job' as const, rotary: true } }, 'rotary'],
  ])('%s is recorded but never started again from history', async (_, overrides, reason) => {
    await (
      await stagePreviewTaskSend(device, { ...task, ...overrides } as any, { taskBlob: jobBytes, taskTime: 1 })
    ).accept();

    const [record] = await listRecords();

    expect(record.replay).toEqual({ available: false, reason });
    expect(record.blob).toBeDefined();
  });

  test('a machine file and a restart are receipts without bytes of their own', async () => {
    await (await stageMachineFileStart(device, { fileName: 'A.fc', imageUrl: 'blob:file', taskTime: 60 })).accept();
    await (await stageRestart(device, { fileName: 'Coaster', taskTime: 30 })).accept();

    const records = await listRecords();

    expect(records.find(({ kind }) => kind === 'machine-file')).toMatchObject({
      blob: undefined,
      name: 'A.fc',
      origin: 'monitor',
      replay: { available: false, reason: 'machine-file' },
    });
    expect(records.find(({ kind }) => kind === 'restart')).toMatchObject({
      blob: undefined,
      replay: { available: false, reason: 'no-bytes' },
    });
  });
});

describe('isLostAnswer', () => {
  test.each([
    [{ error: 'TIMEOUT', status: 'error', text: 'TIMEOUT' }, true],
    [{ error: 'TIMEOUT', info: 'connection timeout' }, true],
    [{ status: 'fatal' }, true],
    [{ error: ['DISCONNECTED'] }, true],
    [Object.assign(new Error('x'), { error: ['START_FAILED'] }), false],
    [{ error: ['FILE_NOT_FOUND'], status: 'error' }, false],
    [new Error('No device selected'), false],
    [null, false],
  ])('%p → %p', (error, expected) => {
    expect(isLostAnswer(error)).toBe(expected);
  });
});

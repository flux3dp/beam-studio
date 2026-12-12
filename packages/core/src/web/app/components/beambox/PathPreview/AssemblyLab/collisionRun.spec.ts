import type { CollisionInput } from './collision';
import { createCollisionSession, runCollision } from './collisionRun';
import { createCollisionWorker } from './collisionWorker';

jest.mock('./collisionWorker', () => ({ createCollisionWorker: jest.fn() }));

const input: CollisionInput = { instances: [], parts: [] };
const mockCreate = jest.mocked(createCollisionWorker);
const createStub = () => {
  const worker = {
    onerror: jest.fn(),
    onmessage: jest.fn(),
    onmessageerror: jest.fn(),
    postMessage: jest.fn(),
    terminate: jest.fn(),
  };

  mockCreate.mockReturnValueOnce(worker as unknown as Worker);

  return worker;
};

beforeEach(() => mockCreate.mockReset());
afterEach(() => jest.useRealTimers());

test('cancelled and oversized requests allocate no worker', async () => {
  const controller = new AbortController();

  controller.abort();
  await expect(runCollision(input, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  await expect(runCollision({ instances: [], parts: Array(513) }, new AbortController().signal)).rejects.toThrow(
    RangeError,
  );
  expect(mockCreate).not.toHaveBeenCalled();
});

test('a newer snapshot has an independent worker and ignores an obsolete response after cancellation', async () => {
  const controller = new AbortController();
  const oldWorker = createStub();
  const oldJob = runCollision(input, controller.signal);

  controller.abort();

  const worker = createStub();
  const newJob = runCollision(input, new AbortController().signal);

  oldWorker.onmessage({ data: { pairs: [] } });
  worker.onmessage({ data: { pairs: [['a', 'b']] } });
  await expect(oldJob).rejects.toMatchObject({ name: 'AbortError' });
  await expect(newJob).resolves.toEqual([['a', 'b']]);
  expect(worker.postMessage).toHaveBeenCalledWith(input);
  expect(worker.terminate).toHaveBeenCalledTimes(1);
  expect(oldWorker.terminate).toHaveBeenCalledTimes(1);
});

test('cancellation wins even between message delivery and a queued promise continuation', async () => {
  const controller = new AbortController();
  const worker = createStub();
  const job = runCollision(input, controller.signal);

  worker.onmessage({ data: { pairs: [] } });
  controller.abort();
  await expect(job).rejects.toMatchObject({ name: 'AbortError' });
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});

test('time budget aborts a stalled worker without a false clear result', async () => {
  jest.useFakeTimers();

  const worker = createStub();
  const job = runCollision(input, new AbortController().signal);

  jest.advanceTimersByTime(10_000);
  await expect(job).rejects.toThrow('timed out');
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});

test.each(['error', 'messageerror', 'malformed', 'budget', 'post'])('cleans up on %s failure', async (kind) => {
  const worker = createStub();

  if (kind === 'post') {
    worker.postMessage.mockImplementationOnce(() => {
      throw new Error('Cannot clone');
    });
  }

  const job = runCollision(input, new AbortController().signal);

  if (kind === 'error') worker.onerror({ message: 'Worker startup failed' });

  if (kind === 'messageerror') worker.onmessageerror();

  if (kind === 'malformed') worker.onmessage({ data: undefined });

  if (kind === 'budget') worker.onmessage({ data: { error: 'Too many test pairs' } });

  await expect(job).rejects.toThrow();
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});

describe('mounted assembly collision session', () => {
  const makeInput = (): CollisionInput => ({
    instances: [
      {
        id: 'placement',
        matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
        partId: 'sheet',
      },
    ],
    parts: [{ id: 'sheet', positions: new Float32Array([0, 0, 1, 1, 0, 1, 0, 1, 1]) }],
  });

  test('reuses a warm worker and cap geometry until the source buffer changes', async () => {
    const session = createCollisionSession();
    const worker = createStub();
    const signal = new AbortController().signal;
    const first = makeInput();

    expect(mockCreate).not.toHaveBeenCalled();

    const one = session.run(first, signal);

    expect(worker.postMessage).toHaveBeenCalledWith({ ...first, ticket: 1 });
    worker.onmessage({ data: { pairs: [], ticket: 1 } });
    await expect(one).resolves.toEqual([]);
    expect(worker.terminate).not.toHaveBeenCalled();

    const moved = makeInput();

    moved.parts[0].positions = first.parts[0].positions;
    moved.instances[0].matrix[12] = 12;

    const two = session.run(moved, signal);

    expect(worker.postMessage).toHaveBeenLastCalledWith({ instances: moved.instances, ticket: 2 });
    worker.onmessage({ data: { pairs: [], ticket: 2 } });
    await expect(two).resolves.toEqual([]);

    const rebuilt = makeInput();
    const three = session.run(rebuilt, signal);

    expect(worker.postMessage).toHaveBeenLastCalledWith({ ...rebuilt, ticket: 3 });
    worker.onmessage({ data: { pairs: [], ticket: 3 } });
    await expect(three).resolves.toEqual([]);
    expect(mockCreate).toHaveBeenCalledTimes(1);
    session.dispose();
    session.dispose();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    await expect(session.run(first, signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  test('sends only one job at a time, drops intermediate poses and ignores late duplicate replies', async () => {
    const session = createCollisionSession();
    const worker = createStub();
    const signal = new AbortController().signal;
    const first = session.run(input, signal);
    const middle = session.run(input, signal);
    const latest = session.run(input, signal);

    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    await expect(middle).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    worker.onmessage({ data: { pairs: [['a', 'b']], ticket: 1 } });
    expect(worker.postMessage).toHaveBeenCalledTimes(2);
    expect(worker.postMessage).toHaveBeenLastCalledWith({ ...input, ticket: 3 });
    worker.onmessage({ data: { pairs: [['old', 'wrong']], ticket: 1 } });
    worker.onmessage({ data: { pairs: [['c', 'd']], ticket: 3 } });
    await expect(latest).resolves.toEqual([['c', 'd']]);
    session.dispose();
  });

  test('aborting a running or queued pose does not interrupt worker startup', async () => {
    const session = createCollisionSession();
    const worker = createStub();
    const running = new AbortController();
    const queued = new AbortController();
    const first = session.run(input, running.signal);

    running.abort();

    const second = session.run(input, queued.signal);

    queued.abort();
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    await expect(second).rejects.toMatchObject({ name: 'AbortError' });
    worker.onmessage({ data: { pairs: [], ticket: 1 } });
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    expect(worker.terminate).not.toHaveBeenCalled();

    const current = session.run(input, new AbortController().signal);

    worker.onmessage({ data: { pairs: [], ticket: 3 } });
    await expect(current).resolves.toEqual([]);
    expect(mockCreate).toHaveBeenCalledTimes(1);
    session.dispose();
  });

  test('disposing a busy lab cancels queued results and ignores outstanding messages', async () => {
    const session = createCollisionSession();
    const worker = createStub();
    const signal = new AbortController().signal;
    const old = session.run(input, signal);
    const latest = session.run(input, signal);

    session.dispose();
    worker.onmessage({ data: { pairs: [], ticket: 1 } });
    await expect(old).rejects.toMatchObject({ name: 'AbortError' });
    await expect(latest).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.postMessage).toHaveBeenCalledTimes(1);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  test('worker startup errors are handled locally and retry sends the full geometry', async () => {
    const session = createCollisionSession();
    const broken = createStub();
    const preventDefault = jest.fn();
    const signal = new AbortController().signal;
    const snapshot = makeInput();
    const first = session.run(snapshot, signal);

    broken.onerror({ message: 'importScripts failed', preventDefault });
    await expect(first).rejects.toThrow('importScripts failed');
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(broken.terminate).toHaveBeenCalledTimes(1);

    const worker = createStub();
    const retry = session.run(snapshot, signal);

    expect(worker.postMessage).toHaveBeenCalledWith({ ...snapshot, ticket: 2 });
    broken.onmessage({ data: { pairs: [['a', 'b']], ticket: 2 } });
    worker.onmessage({ data: { pairs: [], ticket: 2 } });
    await expect(retry).resolves.toEqual([]);
    session.dispose();
  });

  test('a stalled superseded job is terminated and its replacement starts on a fresh worker', async () => {
    jest.useFakeTimers();

    const session = createCollisionSession();
    const stale = createStub();
    const signal = new AbortController().signal;
    const first = session.run(input, signal);
    const latest = session.run(input, signal);

    await expect(first).rejects.toMatchObject({ name: 'AbortError' });

    const worker = createStub();

    jest.advanceTimersByTime(10_000);
    expect(stale.terminate).toHaveBeenCalledTimes(1);
    expect(worker.postMessage).toHaveBeenCalledWith({ ...input, ticket: 2 });
    worker.onmessage({ data: { pairs: [], ticket: 2 } });
    await expect(latest).resolves.toEqual([]);
    session.dispose();
  });

  test('supersession wins even if the older response was already delivered in this turn', async () => {
    const session = createCollisionSession();
    const worker = createStub();
    const signal = new AbortController().signal;
    const first = session.run(input, signal);

    worker.onmessage({ data: { pairs: [], ticket: 1 } });

    const second = session.run(input, signal);

    worker.onmessage({ data: { pairs: [['a', 'b']], ticket: 2 } });
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    await expect(second).resolves.toEqual([['a', 'b']]);
    session.dispose();
  });
});

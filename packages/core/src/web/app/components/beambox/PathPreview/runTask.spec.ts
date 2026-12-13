import { createTaskWorker } from './createTaskWorker';
import type { TaskInput } from './prepareTask';
import { runTask } from './runTask';

jest.mock('./createTaskWorker', () => ({ createTaskWorker: jest.fn() }));

const input: TaskInput = { blob: new Blob(['task']), dpmm: 10, kind: 'fcode', spinning: null };

describe('path preparation worker', () => {
  const worker = { onerror: jest.fn(), onmessage: jest.fn(), postMessage: jest.fn(), terminate: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(createTaskWorker).mockReturnValue(worker as unknown as Worker);
  });

  it('terminates on cancellation and ignores a queued result', async () => {
    const controller = new AbortController();
    const job = runTask(input, controller.signal);

    expect(worker.postMessage).toHaveBeenCalledWith(input);
    controller.abort();
    worker.onmessage({ data: {} });
    await expect(job).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('does not create a worker for an expired job', async () => {
    const controller = new AbortController();

    controller.abort();
    await expect(runTask(input, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(createTaskWorker).not.toHaveBeenCalled();
  });

  it('terminates after a parse error without retrying on the UI thread', async () => {
    const job = runTask(input, new AbortController().signal);

    worker.onmessage({ data: { error: 'parse error' } });
    await expect(job).rejects.toThrow('parse error');
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('handles worker startup failures without leaking an unhandled error to the editor', async () => {
    const job = runTask(input, new AbortController().signal);
    const event = new ErrorEvent('error', { cancelable: true, message: 'Worker blocked' });

    worker.onerror(event);
    await expect(job).rejects.toThrow('Worker blocked');
    expect(event.defaultPrevented).toBe(true);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('rejects an invalid response and releases the worker instead of hanging preparation', async () => {
    const job = runTask(input, new AbortController().signal);

    worker.onmessage({ data: null });
    await expect(job).rejects.toThrow('Invalid path preview response');
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('terminates after a successful transfer', async () => {
    const result = { preview: { timeInterval: new Float64Array([1]) } };
    const job = runTask(input, new AbortController().signal);

    worker.onmessage({ data: result });
    await expect(job).resolves.toBe(result);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });
});

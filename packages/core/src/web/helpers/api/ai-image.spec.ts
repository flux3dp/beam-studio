const mockGet = jest.fn();

jest.mock('./flux-id', () => ({ axiosFluxId: { get: (...args: unknown[]) => mockGet(...args), post: jest.fn() } }));

import langEn from '@core/app/lang/en';

import { getAiImageHistory, pollTaskUntilComplete } from './ai-image';

const t = langEn.beambox.ai_generate.error;

describe('ai-image error messages', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  it.each([
    [400, t.invalid_request],
    [401, t.unauthorized],
    [402, t.insufficient_credits_detail],
    [404, t.not_found],
    [422, t.invalid_parameters],
    [429, t.too_many_requests],
    [500, t.server_busy],
  ])('maps an HTTP %d error from the interceptor to its message', async (status, message) => {
    mockGet.mockResolvedValue({
      error: { message: `Request failed with status code ${status}`, response: { status } },
    });

    await expect(getAiImageHistory()).resolves.toEqual({ error: message });
  });

  it('keeps the raw message for an unmapped error, and uses the unknown message when there is none', async () => {
    mockGet.mockResolvedValueOnce({ error: { message: 'Network Error' } });
    await expect(getAiImageHistory()).resolves.toEqual({ error: 'Network Error' });

    mockGet.mockResolvedValueOnce({ error: { message: '', response: { status: 418 } } });
    await expect(getAiImageHistory()).resolves.toEqual({ error: t.unknown });
  });

  it('maps a non-ok reply by its status', async () => {
    mockGet.mockResolvedValue({ data: { status: 'error' }, status: 429 });

    await expect(getAiImageHistory()).resolves.toEqual({ error: t.too_many_requests });
  });

  it('shows the server fail_msg as is, and falls back when it is empty', async () => {
    mockGet.mockResolvedValueOnce({
      data: { data: { fail_msg: 'NSFW content', state: 'fail' }, status: 'ok' },
      status: 200,
    });
    await expect(pollTaskUntilComplete('uuid')).resolves.toEqual({ error: 'NSFW content', success: false });

    mockGet.mockResolvedValueOnce({ data: { data: { fail_msg: null, state: 'fail' }, status: 'ok' }, status: 200 });
    await expect(pollTaskUntilComplete('uuid')).resolves.toEqual({ error: t.generation_failed, success: false });

    mockGet.mockResolvedValueOnce({ data: { data: { result_urls: [], state: 'success' }, status: 'ok' }, status: 200 });
    await expect(pollTaskUntilComplete('uuid')).resolves.toEqual({ error: t.no_result, success: false });
  });

  it('reports a timeout with the localized message after the last attempt', async () => {
    jest.useFakeTimers();
    mockGet.mockResolvedValue({ data: { data: { state: 'pending' }, status: 'ok' }, status: 200 });

    const promise = pollTaskUntilComplete('uuid');

    await jest.runAllTimersAsync();

    await expect(promise).resolves.toEqual({ error: t.timed_out, success: false });
    expect(mockGet).toHaveBeenCalledTimes(100);
  });
});

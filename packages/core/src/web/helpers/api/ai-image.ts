import type { AspectRatio } from '@core/app/components/AiGenerate/types';
import i18n from '@core/helpers/i18n';

import type { ResponseWithError } from './flux-id';
import { axiosFluxId } from './flux-id';

const CONFIG = { MAX_ATTEMPTS: 100, POLL_INTERVAL: 3000, TIMEOUT: 30000 };

// Read at call time so the message follows the current language
const getStatusMessage = (status?: number): string | undefined => {
  const t = i18n.lang.beambox.ai_generate.error;
  const messages: Record<number, string> = {
    400: t.invalid_request,
    401: t.unauthorized,
    402: t.insufficient_credits_detail,
    404: t.not_found,
    422: t.invalid_parameters,
    429: t.too_many_requests,
    500: t.server_busy,
  };

  return status === undefined ? undefined : messages[status];
};

export type TaskState = 'fail' | 'pending' | 'success' | 'waiting';

export interface GenerationRequest {
  aspect_ratio: AspectRatio; // e.g., '4:3', '3:4', '16:9', '1:1'
  image_inputs?: Array<File | string>; // Optional: If present, implies 'edit' mode
  max_images: number;
  prompt_data: { inputs: Record<string, string>; style: string };
  seed?: number;
  size: '1K' | '2K' | '4K';
}

export interface AiImageGenerationData {
  aspect_ratio: AspectRatio;
  completed_at: null | string;
  cost_time: null | number;
  created_at: string;
  fail_msg: null | string;
  image_urls: string[];
  max_images: number;
  prompt_data: GenerationRequest['prompt_data'];
  result_urls: null | string[];
  seed?: number;
  size: GenerationRequest['size'];
  state: TaskState;
  task_id: null | string;
  uuid: string;
}

interface ApiResponse<T> {
  data: T;
  status: string;
}

export interface GenerationResult {
  error?: string;
  imageUrls?: string[];
  success: boolean;
}

const handleResponse = async <T>(
  requestPromise: Promise<ResponseWithError<ApiResponse<T>>>,
): Promise<ApiResponse<T> | { code?: string; error: string }> => {
  try {
    const response = await requestPromise;

    if (response.status === 200 && response.data.status === 'ok') {
      return response.data;
    }

    const t = i18n.lang.beambox.ai_generate.error;

    // The flux-id interceptor turns a non-2xx reply into { error }, so the HTTP status is on the error
    if (response.error) {
      return {
        error: getStatusMessage(response.error.response?.status) || response.error.message || t.unknown,
      };
    }

    return { error: getStatusMessage(response.status) || t.unknown };
  } catch (error) {
    console.error('[AI Config] API error:', error);

    return { error: error instanceof Error ? error.message : 'Unknown error' };
  }
};

/**
 * Creates a generation task. Automatically detects mode (edit vs text) based on input.
 */
export const createAiImageTask = async (params: GenerationRequest) => {
  const { image_inputs = [], ...rest } = params;
  const mode = image_inputs.length > 0 ? 'edit' : 'text-to-image';
  const formData = new FormData();
  const payload = { ...rest, seed: params.seed ?? Math.floor(Math.random() * 1000000) };

  // Add primitive fields
  Object.entries(payload).forEach(([key, value]) => {
    formData.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  });

  // Add images
  image_inputs.forEach((input) => formData.append('image_inputs', input));

  const result = await handleResponse<{ uuid: string }>(
    axiosFluxId.post(`api/ai-image/${mode}`, formData, { timeout: CONFIG.TIMEOUT, withCredentials: true }),
  );

  return 'error' in result ? result : { uuid: result.data.uuid };
};

export const queryAiImageStatus = (uuid: string) =>
  handleResponse<AiImageGenerationData>(axiosFluxId.get(`api/ai-image/${uuid}`, { withCredentials: true }));

export const getAiImageHistory = () =>
  handleResponse<AiImageGenerationData[]>(axiosFluxId.get('api/ai-image/history', { withCredentials: true }));

export const pollTaskUntilComplete = async (
  uuid: string,
  onProgress?: (state: TaskState) => void,
): Promise<GenerationResult> => {
  for (let i = 0; i < CONFIG.MAX_ATTEMPTS; i++) {
    const result = await queryAiImageStatus(uuid);

    if ('error' in result) return { error: result.error, success: false };

    const { fail_msg, result_urls, state } = result.data;

    onProgress?.(state);

    if (state === 'success') {
      return result_urls?.length
        ? { imageUrls: result_urls, success: true }
        : { error: i18n.lang.beambox.ai_generate.error.no_result, success: false };
    }

    if (state === 'fail') {
      return { error: fail_msg || i18n.lang.beambox.ai_generate.error.generation_failed, success: false };
    }

    await new Promise((r) => setTimeout(r, CONFIG.POLL_INTERVAL));
  }

  return { error: i18n.lang.beambox.ai_generate.error.timed_out, success: false };
};

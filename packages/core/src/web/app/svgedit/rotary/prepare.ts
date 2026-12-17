import Progress from '@core/app/actions/progress-caller';
import { useDocumentStore } from '@core/app/stores/documentStore';
import workareaManager from '@core/app/svgedit/workarea';
import i18n from '@core/helpers/i18n';
import type { PrepareJobScene } from '@core/interfaces/ISVGCanvas';

import { measureArtwork } from './bounds';
import { dimensions, isChuck, isRotary } from './document';
import { exceedsLength, jobProjection, obscured, project, projectionScale } from './geometry';

export class RotaryJobError extends Error {
  constructor(reason: 'cone_invalid' | 'ring_blocked' | 'ring_outside' | 'task_error' = 'task_error') {
    super(i18n.lang.rotary_object[reason]);
    this.name = 'RotaryJobError';
  }
}

export function prepareRotaryJob(
  signal = new AbortController().signal,
  onProgress = (percentage: number) => Progress.update('fetch-task-code', { percentage }),
): PrepareJobScene | undefined {
  const state = useDocumentStore.getState();

  if (!isRotary(state) || !isChuck(state)) return;

  const settings = dimensions(state);
  const profile = project(settings, true, 0);
  const { autoWarp, shape } = profile;

  if (projectionScale(profile) <= 1e-6) {
    return async () => {
      throw new RotaryJobError('cone_invalid');
    };
  }

  if (!autoWarp && shape !== 'ring') return;

  const root = document.querySelector<SVGSVGElement>('#svgcontent');
  const { height, minY, width } = workareaManager;
  const bed = { height, width, x: 0, y: minY };
  let box;

  try {
    box = measureArtwork(root!);
  } catch {
    return async () => {
      throw new RotaryJobError();
    };
  }

  const projection = jobProjection(project(settings, true, box.width / 10));

  if (shape === 'ring') {
    if (exceedsLength(projection, box.width / 10)) {
      return async () => {
        throw new RotaryJobError('ring_outside');
      };
    }

    if (obscured(projection, box.width / 10)) {
      return async () => {
        throw new RotaryJobError('ring_blocked');
      };
    }

    if (projection.ringTilt === undefined) return;
  }

  return async (scene) => {
    try {
      if (signal.aborted) throw signal.reason ?? new DOMException('Cancelled', 'AbortError');

      const { applyRotary } = await import('./job');

      await applyRotary(scene, projection, box, bed, signal, onProgress);
    } catch (error) {
      if (signal.aborted) throw signal.reason ?? new DOMException('Cancelled', 'AbortError');

      console.warn('Rotary projection failed', error);
      throw new RotaryJobError();
    }
  };
}

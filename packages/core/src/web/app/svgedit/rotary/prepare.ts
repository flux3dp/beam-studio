import Progress from '@core/app/actions/progress-caller';
import en from '@core/app/lang/en';
import { useDocumentStore } from '@core/app/stores/documentStore';
import workareaManager from '@core/app/svgedit/workarea';
import i18n from '@core/helpers/i18n';
import type { PrepareJobScene } from '@core/interfaces/ISVGCanvas';

import { measureArtwork } from './bounds';
import { dimensions, isChuck, isRotary } from './document';
import { exceedsLength, obscured, project } from './geometry';

export class RotaryJobError extends Error {
  constructor(reason: 'ring_blocked' | 'ring_outside' | 'task_error' = 'task_error') {
    super((i18n.lang.rotary_object ?? en.rotary_object!)[reason]);
    this.name = 'RotaryJobError';
  }
}

export function prepareRotaryJob(signal = new AbortController().signal): PrepareJobScene | undefined {
  const state = useDocumentStore.getState();

  if (!isRotary(state) || !isChuck(state)) return;

  const settings = dimensions(state);
  const { autoWarp, offsetX, shape } = project(settings, true, 0);

  if (!autoWarp && !offsetX && shape !== 'ring') return;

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

  const projection = project(settings, true, box.width / 10);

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

    if (projection.ringTilt === undefined && !offsetX) return;
  }

  return async (scene) => {
    try {
      if (signal.aborted) throw signal.reason ?? new DOMException('Cancelled', 'AbortError');

      const { applyRotary } = await import('./job');

      await applyRotary(scene, projection, box, bed, signal, (percentage) =>
        Progress.update('fetch-task-code', { percentage }),
      );
    } catch (error) {
      if (signal.aborted) throw signal.reason ?? new DOMException('Cancelled', 'AbortError');

      console.warn('Rotary projection failed', error);
      throw new RotaryJobError();
    }
  };
}

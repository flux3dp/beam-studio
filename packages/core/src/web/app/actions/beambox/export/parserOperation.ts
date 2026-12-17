import Progress from '@core/app/actions/progress-caller';
import { startOperation } from '@core/helpers/bug-report/trace';
import i18n from '@core/helpers/i18n';

export type PathEngine = 'fluxghost' | 'swiftray';
/** The preview reports stages separately. A percentage is for the current operation only. */
export type PreviewProgress = (stage: 'plan' | 'prepare' | 'render' | 'upload', percentage?: number) => void;

export interface TaskProgress {
  message: string;
  /** 0–100 */
  percentage: number;
  progressKey?: string;
}

export const isCancellation = (error: unknown) =>
  (error instanceof Error && error.name === 'AbortError') ||
  /^(cancel(l?ed)?|abort(ed)?)$/i.test(String(error instanceof Error ? error.message : error).trim());

// Only errors crossing a parser request boundary qualify for recovery. Scene preparation,
// device settings, saving and opening the monitor run outside this boundary.
export class ParserFailureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParserFailureError';
  }
}

export const parserOperation = async <T>(
  engine: PathEngine,
  stage: string,
  {
    caption = i18n.lang.beambox.popup.progress.calculating,
    interrupt,
    onPreviewProgress,
    onProgress,
    signal,
  }: {
    caption?: string;
    interrupt: () => unknown;
    onPreviewProgress?: PreviewProgress;
    onProgress?: (progress: TaskProgress) => void;
    signal?: AbortSignal;
  },
  request: (update: (progress: TaskProgress) => void) => Promise<T>,
): Promise<T> => {
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

  const id = stage === 'upload' ? 'upload-scene' : 'fetch-task';
  const phase = stage === 'upload' ? 'upload' : 'plan';
  const finish = startOperation(engine, stage);
  let active = true;
  let cancel!: () => void;
  const cancelled = new Promise<never>((_, reject) => {
    cancel = async () => {
      if (!active) return;

      active = false;
      reject(new DOMException('Cancelled', 'AbortError'));
      try {
        await interrupt();
      } catch {
        // A socket which has already closed cannot be interrupted.
      }
    };
  });
  const update = (progress: TaskProgress) => {
    if (!active) return;

    if (onPreviewProgress) onPreviewProgress(phase, progress.percentage);
    else if (onProgress) onProgress(progress);
    else Progress.update(id, { caption, ...progress });
  };

  try {
    signal?.addEventListener('abort', cancel, { once: true });

    if (onPreviewProgress) {
      onPreviewProgress(phase);
    } else if (!onProgress) {
      Progress.openSteppingProgress({ caption, id, message: '', onCancel: cancel, showTips: true });
    }

    // An interrupt can replace the parser's response handler. Never wait for a callback after cancel.
    const result = active ? await Promise.race([cancelled, request(update)]) : await cancelled;

    if (!active) throw new DOMException('Cancelled', 'AbortError');

    update({ message: i18n.lang.message.uploading_fcode, percentage: 100 });
    finish('ok');

    return result;
  } catch (error) {
    if (!active || isCancellation(error)) {
      finish('cancelled');
      throw new DOMException('Cancelled', 'AbortError');
    }

    finish('failed', error);
    throw new ParserFailureError(error instanceof Error ? error.message : String(error ?? ''));
  } finally {
    active = false;
    signal?.removeEventListener('abort', cancel);

    if (!onProgress && !onPreviewProgress) Progress.popById(id);
  }
};

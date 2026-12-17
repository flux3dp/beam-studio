import { TimeoutError } from 'rxjs';

import i18n from '@core/helpers/i18n';

export interface CameraReport {
  captured?: number;
  frameRetries?: number;
  panel: 'blank' | 'unchecked' | 'visible';
  reason: 'closed' | 'connect' | 'invalid' | 'timeout';
  reconnects: number;
  stage: 'capture' | 'setup';
  test?: 'cancelled' | 'inconclusive' | 'received';
  total?: number;
}

/** Keep one cause across camera reconnects. Only the scalar report, never the cause, can leave this dialog. */
export class CameraFrameError extends Error {
  readonly report: CameraReport;

  constructor(reason: CameraReport['reason'], cause?: unknown, frameRetries = 0) {
    const { lang } = i18n;
    const messages = {
      closed: lang.message.camera.ws_closed_unexpectedly,
      connect: lang.topbar.alerts.fail_to_connect_with_camera,
      invalid: lang.message.camera.fail_to_transmit_image,
      timeout: lang.support.camera_check.timeout,
    };

    super(messages[reason], { cause });
    this.name = 'CameraFrameError';
    this.report = {
      captured: reason === 'connect' ? undefined : 0,
      frameRetries,
      panel: 'unchecked',
      reason,
      reconnects: 0,
      stage: reason === 'connect' ? 'setup' : 'capture',
      total: reason === 'connect' ? undefined : 1,
    };
  }

  static fromShot(error: unknown, frameRetries = 0): CameraFrameError {
    if (error instanceof CameraFrameError) return error;

    const timedOut = error instanceof TimeoutError || (error instanceof Error && /timed?\s*out/i.test(error.message));

    return new CameraFrameError(timedOut ? 'timeout' : 'closed', error, frameRetries);
  }
}

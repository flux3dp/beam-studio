import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import type { ResendBlock } from '@core/helpers/job-history/replay';
import type { ILang } from '@core/interfaces/ILang';

export interface BlockDescription {
  /** what to do instead, when only the original design can help */
  hint?: string;
  message: string;
  /** the same target can be checked again (connection, busy machine, lost answer) */
  retry: boolean;
}

/** The reason next to a disabled or failed Start Job, naming the machine where it is the cause */
export const describeBlock = (block: ResendBlock, machineName: string, lang: ILang): BlockDescription | null => {
  const t = lang.job_history;
  const fileUnavailable = { hint: t.open_original, message: t.file_unavailable, retry: false };

  return match(block)
    .with({ kind: 'offline' }, () => ({ message: sprintf(t.connect_machine, machineName), retry: true }))
    .with({ kind: 'busy' }, () => ({ message: sprintf(t.busy, machineName), retry: true }))
    .with({ kind: 'setup' }, () => ({ hint: t.open_original, message: t.setup_changed, retry: false }))
    .with({ kind: 'missing' }, () => ({ message: t.last_job_removed, retry: false }))
    .with({ kind: 'failed' }, () => ({ message: lang.message.unable_to_start, retry: false }))
    .with({ kind: 'unknown' }, () => ({ message: t.status.disconnected, retry: true }))
    .with({ kind: 'cancelled' }, () => null)
    .with({ kind: 'unavailable' }, ({ reason }) =>
      match(reason)
        // the bytes depend on the open design or its setup (curve measurement, rotary, where a run stopped)
        .with('curve', 'remaining-path', 'rotary', () => ({ message: t.open_original, retry: false }))
        .with('integrity', 'machine-file', 'no-bytes', 'storage', () => fileUnavailable)
        .exhaustive(),
    )
    .exhaustive();
};

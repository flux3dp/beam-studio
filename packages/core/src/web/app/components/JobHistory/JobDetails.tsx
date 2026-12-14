import React, { useEffect, useId, useRef } from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import { formatSupportMessage } from '@core/helpers/error/formatSupportMessage';
import {
  formatClock,
  formatDateTime,
  getDisplayName,
  getElapsedSeconds,
  getMachineLabel,
  getStatusLabel,
} from '@core/helpers/job-history/format';
import { getReplayBlock } from '@core/helpers/job-history/replay';
import type { JobRecord, MachineSnapshot } from '@core/helpers/job-history/types';
import useI18n from '@core/helpers/useI18n';

import { deleteJobWithConfirm } from './actions';
import { describeBlock } from './describeBlock';
import styles from './JobDetails.module.scss';
import JobThumbnail from './JobThumbnail';
import LayerStrip from './LayerStrip';
import { openRetentionSetting } from './open';
import { showResendPreview } from './show';

interface JobDetailsProps {
  knownMachines: MachineSnapshot[];
  onBack: () => void;
  record: JobRecord;
}

/** One run: full local times with the timezone, what is known of its result, and its actions */
const JobDetails = ({ knownMachines, onBack, record }: JobDetailsProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.job_history;
  const headingRef = useRef<HTMLHeadingElement>(null);
  // the Work Manager can show Details over a Dashboard's History tab that shows them too
  const headingId = useId();

  useEffect(() => {
    headingRef.current?.focus();
  }, [record.id]);

  const time = (value?: number) => (value === undefined ? t.unknown : formatDateTime(value, { withZone: true }));
  const elapsed = getElapsedSeconds(record);
  const replayBlock = getReplayBlock(record);
  const replayNote = replayBlock ? describeBlock(replayBlock, record.machine.name, lang) : null;
  const labels = [
    record.kind === 'remaining-path' ? t.remaining_path : null,
    record.kind === 'machine-file' ? t.machine_file : null,
  ].filter(Boolean);
  const rows: Array<[string, string]> = [
    record.sentAt ? [t.sent, time(record.sentAt)] : [t.attempted, time(record.attemptedAt)],
    [t.result, getStatusLabel(record, lang)],
    [t.started, time(record.startedAt)],
    [t.ended, time(record.endedAt)],
    [t.elapsed, elapsed === null ? t.unknown : formatClock(elapsed)],
    [t.estimated, record.estimate ? formatClock(record.estimate) : t.unknown],
  ];

  const handleDelete = async () => {
    if (await deleteJobWithConfirm(record)) onBack();
  };

  return (
    <section aria-labelledby={headingId} className={styles.details}>
      <div className={styles.header}>
        <h3 className={styles.heading} id={headingId} ref={headingRef} tabIndex={-1}>
          {getDisplayName(record.name, lang)} · {getMachineLabel(record.machine, knownMachines)}
        </h3>
        <Button onClick={onBack}>{lang.global.back}</Button>
      </div>
      <div className={styles.summary}>
        <div className={styles.layers}>
          <LayerStrip layers={record.layers} />
          {record.layers && record.layers.length > 0 && (
            <div className={styles['layer-names']}>
              {t.layers}: {record.layers.map(({ name }) => name).join(', ')}
            </div>
          )}
          {labels.length > 0 && <div className={styles.labels}>{labels.join(' · ')}</div>}
        </div>
        <JobThumbnail asset={record.thumbnail} />
      </div>
      <dl className={styles.grid}>
        {rows.map(([label, value]) => (
          <div className={styles.cell} key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {record.status === 'disconnected' && (
        <p className={styles.note}>
          {[
            record.lastSeenAt ? sprintf(t.last_seen, formatDateTime(record.lastSeenAt, { withZone: true })) : null,
            record.lastProgress !== undefined ? `${Math.round(record.lastProgress * 100)}%` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {replayNote && (
        <p className={styles.note}>
          {formatSupportMessage(replayNote.message)}
          {replayNote.hint ? ` ${replayNote.hint}` : ''}
        </p>
      )}
      <div className={styles.actions}>
        <Button
          disabled={!!replayBlock}
          onClick={() => showResendPreview({ fromHistory: true, recordId: record.id })}
          type="primary"
        >
          {t.resend}
        </Button>
        <Button danger onClick={handleDelete}>
          {t.delete_from_history}
        </Button>
        <Button onClick={openRetentionSetting} type="link">
          {t.finished_jobs_to_keep}
        </Button>
      </div>
    </section>
  );
};

export default JobDetails;

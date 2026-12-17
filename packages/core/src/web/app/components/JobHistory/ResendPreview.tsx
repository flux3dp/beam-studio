import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Button, Progress, Spin } from 'antd';
import { sprintf } from 'sprintf-js';

import DraggableModal from '@core/app/widgets/DraggableModal';
import { discoverManager } from '@core/helpers/api/discover';
import DeviceMaster from '@core/helpers/device-master';
import { formatSupportMessage } from '@core/helpers/error/formatSupportMessage';
import {
  formatClock,
  formatDateTime,
  getDisplayName,
  getKnownMachines,
  getMachineTitle,
  getStatusLabel,
} from '@core/helpers/job-history/format';
import { getLastJob } from '@core/helpers/job-history/grouping';
import type { ResendBlock } from '@core/helpers/job-history/replay';
import { launchResend, preflightResend } from '@core/helpers/job-history/resend';
import type { JobRecord } from '@core/helpers/job-history/types';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { describeBlock } from './describeBlock';
import JobThumbnail from './JobThumbnail';
import LayerStrip from './LayerStrip';
import styles from './ResendPreview.module.scss';
import useJobHistory from './useJobHistory';

export interface ResendPreviewProps {
  /** "Resend last job…": the last dispatch to this machine, whatever it was */
  lastOf?: { key: string; name: string };
  /** opened from history: Back returns there */
  onBack?: () => void;
  /** Start may switch the shared connection: the caller closes a Dashboard of another machine first */
  onBeforeStart?: (record: JobRecord) => void;
  onClose: () => void;
  /** a run started; the caller shows it in the machine's Dashboard */
  onStarted: (device: IDeviceInfo) => void;
  /** a run chosen in history */
  recordId?: string;
}

const useDiscoveredDevices = (): IDeviceInfo[] => {
  const [devices, setDevices] = useState<IDeviceInfo[]>(() => DeviceMaster.getAvailableDevices() ?? []);

  useEffect(() => discoverManager.register('job-history-resend-preview', (list) => setDevices([...list])), []);

  return devices;
};

/**
 * The saved job, as it will run: shown from local data only (no machine selected, nothing written),
 * started on the original machine by an explicit Start Job, never automatically.
 */
const ResendPreview = ({
  lastOf,
  onBack,
  onBeforeStart,
  onClose,
  onStarted,
  recordId,
}: ResendPreviewProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.job_history;
  const { historyOff, loadState, pointers, records, refresh } = useJobHistory();
  const devices = useDiscoveredDevices();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [progress, setProgress] = useState<null | number>(null);
  const [launchBlock, setLaunchBlock] = useState<null | ResendBlock>(null);
  // bumped by Retry: the same target is checked again even when nothing else changed
  const [checkCount, setCheckCount] = useState(0);
  const isLoaded = loadState === 'ready';

  const resolved = useMemo(() => {
    if (!isLoaded) return null;

    if (lastOf) return getLastJob(lastOf.key, { historyOff, pointers, records });

    const record = records.find(({ id }) => id === recordId);

    return record ? ({ kind: 'found', record } as const) : ({ kind: 'removed' } as const);
  }, [historyOff, isLoaded, lastOf, pointers, recordId, records]);
  const record = resolved?.kind === 'found' ? resolved.record : null;

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const knownMachines = useMemo(
    () => [
      ...getKnownMachines(records),
      ...devices.map(({ model, name, serial, uuid, version }) => ({ model, name, serial, uuid, version })),
    ],
    [devices, records],
  );
  const machineTitle = record ? getMachineTitle(record.machine, knownMachines) : (lastOf?.name ?? '');
  const preflightBlock = useMemo(
    () => (record ? preflightResend(record, devices) : null),
    // eslint-disable-next-line hooks/exhaustive-deps
    [checkCount, devices, record],
  );
  const block = launchBlock ?? preflightBlock;
  const description = block && record ? describeBlock(block, record.machine.name, lang) : null;
  // a refused or unanswered start can be tried again with Start; anything else must change first
  const canStart = !!record && !isLaunching && (!block || block.kind === 'failed' || block.kind === 'unknown');

  const handleStart = async () => {
    if (!record || !canStart) return;

    setIsLaunching(true);
    setLaunchBlock(null);
    onBeforeStart?.(record);

    try {
      const result = await launchResend(record.id, { onProgress: setProgress });

      if (result.ok === true) {
        onStarted(result.device);

        return;
      }

      // the user cancelled the connection: nothing to explain, and Start stays available (describeBlock gives no
      // message or Retry for it, so keeping it as a block would leave Start disabled with no way back)
      setLaunchBlock(result.block.kind === 'cancelled' ? null : result.block);
    } finally {
      setIsLaunching(false);
      setProgress(null);
    }
  };

  const handleRetry = () => {
    // checks the same target again; starting still needs Start Job
    setLaunchBlock(null);
    setCheckCount((count) => count + 1);
    void refresh();
  };

  const renderNotice = () => {
    if (!isLoaded) {
      if (loadState === 'error' || loadState === 'unavailable') {
        return (
          <div className={styles.notice} role="alert">
            <p>{t.load_failed}</p>
            <Button onClick={() => void refresh()}>{lang.alert.retry}</Button>
          </div>
        );
      }

      return (
        <div className={styles.notice} role="status">
          <Spin size="small" /> {t.loading_job}
        </div>
      );
    }

    if (record) return null;

    const message = {
      none: [t.empty_machine, t.empty_hint],
      off: [t.history_off],
      removed: [t.last_job_removed],
    }[resolved!.kind as 'none' | 'off' | 'removed'];

    return (
      <div className={styles.notice} role="status">
        {message.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    );
  };

  const renderRecord = (job: JobRecord) => {
    const sentLine = job.sentAt
      ? `${t.sent} ${formatDateTime(job.sentAt)}`
      : `${t.attempted} ${formatDateTime(job.attemptedAt)}`;
    const labels = [
      job.kind === 'remaining-path' ? t.remaining_path : null,
      job.kind === 'machine-file' ? t.machine_file : null,
    ].filter(Boolean);

    return (
      <>
        <div className={styles.summary}>
          <JobThumbnail asset={job.thumbnail} />
          <div className={styles.info}>
            <div className={styles.name}>{getDisplayName(job.name, lang)}</div>
            <div className={styles.meta}>
              {sentLine}
              {job.estimate ? ` · ${t.estimated} ${formatClock(job.estimate)}` : ''}
            </div>
            {job.layers && job.layers.length > 0 && (
              <div className={styles.meta}>
                <LayerStrip layers={job.layers} /> {job.layers.map(({ name }) => name).join(', ')}
              </div>
            )}
            <div className={styles.meta}>
              {t.result}: {getStatusLabel(job, lang)}
              {job.status === 'disconnected' && job.lastSeenAt
                ? ` · ${sprintf(t.last_seen, formatDateTime(job.lastSeenAt))}`
                : ''}
            </div>
            {labels.length > 0 && <div className={styles.labels}>{labels.join(' · ')}</div>}
          </div>
        </div>
        <ul className={styles.notes}>
          <li>{t.same_settings}</li>
          <li>{t.check_material}</li>
          {job.requirements.variableText && <li>{t.variable_text}</li>}
        </ul>
      </>
    );
  };

  return (
    <DraggableModal
      footer={
        <div className={styles.footer}>
          <div aria-live="polite" className={styles.status}>
            {isLaunching && (
              <div className={styles.progress}>
                {t.status.sending}
                <Progress percent={progress ?? 0} showInfo={false} size="small" />
              </div>
            )}
            {!isLaunching && description && (
              <>
                <span className={styles.reason}>{formatSupportMessage(description.message)}</span>
                {description.hint && <span className={styles.hint}>{description.hint}</span>}
              </>
            )}
          </div>
          <div className={styles.buttons}>
            <Button disabled={isLaunching} onClick={onBack ?? onClose}>
              {onBack ? lang.global.back : lang.alert.cancel}
            </Button>
            {!isLaunching && description?.retry && block?.kind !== 'unknown' && (
              <Button onClick={handleRetry}>{lang.alert.retry}</Button>
            )}
            <Button disabled={!canStart} loading={isLaunching} onClick={handleStart} type="primary">
              {lang.monitor.go}
            </Button>
          </div>
        </div>
      }
      maskClosable={false}
      onCancel={isLaunching ? undefined : onClose}
      open
      scrollableContent
      title={
        <div className={styles.title}>
          <h2 className={styles.heading} ref={headingRef} tabIndex={-1}>
            {t.resend_job}
          </h2>
          <span className={styles.machine}>{machineTitle}</span>
        </div>
      }
      width={560}
    >
      <div className={styles.body}>{record ? renderRecord(record) : renderNotice()}</div>
    </DraggableModal>
  );
};

export default ResendPreview;

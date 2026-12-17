import React, { useEffect, useMemo, useRef, useState } from 'react';

import {
  CheckOutlined,
  DeleteOutlined,
  FolderOpenOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { Alert, Button, Checkbox, Modal, Pagination, Segmented, Select, Spin, Tooltip } from 'antd';
import { sprintf } from 'sprintf-js';

import { promarkModels } from '@core/app/actions/beambox/constant';
import DeviceMaster from '@core/helpers/device-master';
import { useDeviceList } from '@core/helpers/hooks/useDeviceList';
import {
  formatClock,
  formatCount,
  getDisplayName,
  getMachineKey,
  getMachineLabel,
  getMachineTitle,
} from '@core/helpers/job-history/format';
import { createProductionQueue, type QueueJob } from '@core/helpers/production-queue';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import JobThumbnail from './JobThumbnail';
import { getOpenDashboardMachine } from './open';
import styles from './QueuePanel.module.scss';

interface QueuePanelProps {
  initialMachine?: { key: string; name: string };
  onBusy: (busy: boolean) => void;
  onStarted: (device: IDeviceInfo) => void;
}

type Queue = ReturnType<typeof createProductionQueue>;
type Details = Awaited<ReturnType<Queue['details']>>;
type Operation = 'complete' | 'remove' | 'start';

const PAGE_SIZE = 12;
const jobLabel = ({ fileName }: QueueJob) => getDisplayName(fileName);

// The machine has one command stream. Let an in-flight preview settle before the next
// operation, even when a new tab or machine has replaced the old list.
let pending = Promise.resolve();

const schedule = (task: () => Promise<void>) => {
  pending = pending.then(task).catch((error) => console.error('Queue task failed', error));
};

const QueuePanel = ({ initialMachine, onBusy, onStarted }: QueuePanelProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.production_queue;
  const h = lang.job_history;
  const devices = useDeviceList('production-queue', {
    filter: (item) => item.source !== 'swiftray' && !promarkModels.has(item.model),
  });
  const dashboard = getOpenDashboardMachine();
  const [target, setTarget] = useState(initialMachine);
  const [session, setSession] = useState<{ device: IDeviceInfo; jobs: QueueJob[]; queue: Queue }>();
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [completed, setCompleted] = useState(false);
  const [selected, setSelected] = useState<QueueJob[]>([]);
  const [page, setPage] = useState(1);
  const [details, setDetails] = useState(new Map<QueueJob, Details>());
  const [progress, setProgress] = useState('');
  const [confirm, setConfirm] = useState<{ jobs: QueueJob[]; operation: 'remove' | 'start' }>();
  const busy = Boolean(progress);
  const device = devices.find(
    (item) => getMachineKey(item) === target?.key && (!dashboard || dashboard === target?.key),
  );
  const active = useRef(false);

  useEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
    };
  }, []);

  // Discovery can replace every entry when another machine joins. Reconnect only
  // when our chosen machine changes, disappears or is explicitly refreshed.
  useEffect(() => {
    let current = true;

    setSession(undefined);
    setSelected([]);
    setConfirm(undefined);
    setLoading(Boolean(device));
    setFailed(false);

    if (device) {
      schedule(async () => {
        if (!current) return;

        try {
          const result = await DeviceMaster.select(device);

          if (!current) return;

          if (!result.success) throw new Error('Device unavailable');

          const queue = createProductionQueue(device, () => current);
          const jobs = await queue.list();

          if (current) setSession({ device, jobs, queue });
        } catch {
          if (current) setFailed(true);
        } finally {
          if (current) setLoading(false);
        }
      });
    }

    return () => {
      current = false;
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [device?.uuid, device?.serial, revision]);

  const jobs = useMemo(() => session?.jobs.filter((job) => job.completed === completed) ?? [], [completed, session]);
  const currentPage = Math.min(page, Math.ceil(jobs.length / PAGE_SIZE) || 1);
  const visible = useMemo(
    () => jobs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [currentPage, jobs],
  );

  useEffect(() => {
    let current = true;

    if (!busy) setDetails(new Map());

    if (session && !busy) {
      schedule(async () => {
        for (const job of visible) {
          if (!current) return;

          try {
            const data = await session.queue.details(job);

            if (current) setDetails((previous) => new Map(previous).set(job, data));
          } catch {
            // Older files may lack a preview. The file itself remains actionable.
          }
        }
      });
    }

    return () => {
      current = false;
    };
  }, [busy, session, visible]);

  const run = (operation: Operation, batch: QueueJob[]) => {
    if (busy || !session || !batch.length) return;

    setConfirm(undefined);
    setProgress(`0 / ${batch.length}`);
    onBusy(true);
    setErrors([]);
    schedule(async () => {
      const failures: string[] = [];

      try {
        for (const [index, job] of batch.entries()) {
          if (!active.current) return;

          try {
            await session.queue[operation](job);
          } catch {
            failures.push(jobLabel(job));
          }

          setProgress(`${index + 1} / ${batch.length}`);
        }

        if (operation === 'start' && !failures.length) {
          onStarted(session.device);

          return;
        }

        setErrors(failures);
        setRevision((value) => value + 1);
      } finally {
        onBusy(false);
        setProgress('');
      }
    });
  };

  const options = devices.map((item) => ({
    disabled: Boolean(dashboard && dashboard !== getMachineKey(item)),
    label: getMachineLabel(item, devices),
    value: getMachineKey(item),
  }));

  if (target && !options.some(({ value }) => value === target.key)) {
    options.push({ disabled: true, label: target.name, value: target.key });
  }

  const done = session?.jobs.filter((job) => job.completed).length ?? 0;
  const pendingCount = (session?.jobs.length ?? 0) - done;
  const removing = confirm?.operation === 'remove';

  return (
    <section aria-label={t.queue} className={styles.panel}>
      <div className={styles.toolbar}>
        <Segmented
          disabled={busy}
          onChange={(value) => {
            setCompleted(value === 'completed');
            setSelected([]);
            setPage(1);
            setErrors([]);
          }}
          options={[
            { label: session ? `${t.pending} · ${pendingCount}` : t.pending, value: 'pending' },
            { label: session ? `${t.completed} · ${done}` : t.completed, value: 'completed' },
          ]}
          value={completed ? 'completed' : 'pending'}
        />
        <div className={styles.controls}>
          <Select
            aria-label={h.machine}
            className={styles.picker}
            disabled={busy || loading}
            onChange={(key: string) => {
              setTarget({ key, name: devices.find((item) => getMachineKey(item) === key)?.name ?? key });
              setErrors([]);
              setPage(1);
            }}
            options={options}
            placeholder={t.select_machine}
            popupMatchSelectWidth={false}
            value={target?.key}
          />
          <Button
            aria-label={t.refresh}
            disabled={busy || !device}
            icon={<ReloadOutlined />}
            loading={loading}
            onClick={() => {
              setErrors([]);
              setRevision((value) => value + 1);
            }}
            title={t.refresh}
          />
        </div>
      </div>
      {!!errors.length && <Alert message={sprintf(t.action_failed, errors.join(', '))} showIcon type="error" />}
      {failed && <Alert message={t.load_failed} showIcon type="error" />}
      {session && jobs.length > 0 ? (
        <>
          <div className={styles.bulk}>
            <Checkbox
              aria-label={t.select_all}
              checked={selected.length === jobs.length}
              disabled={busy}
              indeterminate={selected.length > 0 && selected.length < jobs.length}
              onChange={(event) => setSelected(event.target.checked ? jobs : [])}
            />
            <span aria-live="polite" className={styles.title}>
              {progress ||
                (selected.length ? sprintf(t.selected, selected.length) : formatCount(jobs.length, 'job_count', lang))}
            </span>
            {selected.length > 0 && (
              <div className={styles.controls}>
                {!completed && (
                  <Button
                    aria-label={t.complete}
                    disabled={busy}
                    icon={<CheckOutlined />}
                    onClick={() => run('complete', selected)}
                    size="small"
                  >
                    {t.complete}
                  </Button>
                )}
                <Button
                  aria-label={h.delete}
                  danger
                  disabled={busy}
                  icon={<DeleteOutlined />}
                  onClick={() => setConfirm({ jobs: selected, operation: 'remove' })}
                  size="small"
                  type="text"
                >
                  {h.delete}
                </Button>
              </div>
            )}
          </div>
          <ul className={styles.list} key={currentPage}>
            {visible.map((job) => {
              const info = details.get(job);
              const checked = selected.includes(job);
              const label = jobLabel(job);

              return (
                <li className={styles.row} data-selected={checked} key={job.fileName}>
                  <Checkbox
                    aria-label={label}
                    checked={checked}
                    disabled={busy}
                    onChange={() => setSelected(checked ? selected.filter((item) => item !== job) : [...selected, job])}
                  />
                  <JobThumbnail blob={info?.thumbnail} size="queue" />
                  <div className={styles.title}>
                    <Tooltip title={label} trigger="click">
                      <button className={styles.name} type="button">
                        {label}
                      </button>
                    </Tooltip>
                    {info?.incompatible && <div className={styles.meta}>{lang.canvas_control.not_supported}</div>}
                    {info?.duration != null && !info.incompatible && (
                      <div className={styles.meta}>
                        {h.estimated} · {formatClock(info.duration)}
                      </div>
                    )}
                  </div>
                  {!selected.length && (
                    <div className={styles.controls}>
                      {!completed && (
                        <>
                          <Button
                            aria-label={t.start}
                            disabled={busy || info?.incompatible}
                            icon={<PlayCircleOutlined />}
                            onClick={() => setConfirm({ jobs: [job], operation: 'start' })}
                            size="small"
                            title={t.start}
                          >
                            {t.start}
                          </Button>
                          <Button
                            aria-label={t.complete}
                            disabled={busy}
                            icon={<CheckOutlined />}
                            onClick={() => run('complete', [job])}
                            size="small"
                            title={t.complete}
                            type="text"
                          >
                            {t.complete}
                          </Button>
                        </>
                      )}
                      <Button
                        aria-label={h.delete}
                        danger
                        disabled={busy}
                        icon={<DeleteOutlined />}
                        onClick={() => setConfirm({ jobs: [job], operation: 'remove' })}
                        size="small"
                        title={h.delete}
                        type="text"
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <Pagination
            current={currentPage}
            hideOnSinglePage
            onChange={setPage}
            pageSize={PAGE_SIZE}
            showSizeChanger={false}
            size="small"
            total={jobs.length}
          />
        </>
      ) : (
        !failed && (
          <div className={styles.notice} role="status">
            {loading ? (
              <Spin />
            ) : (
              <>
                <FolderOpenOutlined />
                {!target
                  ? t.select_machine
                  : device
                    ? t.empty
                    : sprintf(lang.machine_checklist.offline, { machine: target.name })}
              </>
            )}
          </div>
        )
      )}
      {confirm && session && (
        <Modal
          cancelText={lang.global.cancel}
          centered
          okButtonProps={{ danger: removing }}
          okText={removing ? h.delete : t.start}
          onCancel={() => setConfirm(undefined)}
          onOk={() => run(confirm.operation, confirm.jobs)}
          open
          title={
            removing
              ? sprintf(t.confirm_delete, confirm.jobs.length)
              : sprintf(t.confirm_start, jobLabel(confirm.jobs[0]), getMachineTitle(session.device, devices))
          }
        >
          {removing ? (
            <div className={styles.summary}>
              {getMachineTitle(session.device, devices)}
              <br />
              {confirm.jobs.map(jobLabel).join(', ')}
            </div>
          ) : (
            <div className={styles.controls}>
              <JobThumbnail blob={details.get(confirm.jobs[0])?.thumbnail} size="small" />
              {h.check_material}
            </div>
          )}
        </Modal>
      )}
    </section>
  );
};

export default QueuePanel;

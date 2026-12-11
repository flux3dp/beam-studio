import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import { DownOutlined, RightOutlined } from '@ant-design/icons';
import { Button, List, Select, Spin } from 'antd';
import classNames from 'classnames';

import MachineMenuIcons from '@core/app/icons/machine-menu/MachineMenuIcons';
import isWeb from '@core/helpers/is-web';
import {
  formatCount,
  formatDateTime,
  getDisplayName,
  getKnownMachines,
  getMachineKey,
  getMachineLabel,
  getStatusLabel,
} from '@core/helpers/job-history/format';
import type { JobGroup } from '@core/helpers/job-history/grouping';
import { groupRecords } from '@core/helpers/job-history/grouping';
import type { JobRecord } from '@core/helpers/job-history/types';
import { isFinished } from '@core/helpers/job-history/types';
import useI18n from '@core/helpers/useI18n';

import JobDetails from './JobDetails';
import styles from './JobHistoryPanel.module.scss';
import LayerStrip from './LayerStrip';
import { openJobHistory, openRetentionSetting } from './open';
import { showResendPreview } from './show';
import useJobHistory from './useJobHistory';

export const HISTORY_HEADING_ID = 'job-history-heading';

const ALL = '__all__';
const PAGE_SIZE = 50;

interface MachineFilter {
  key: string;
  name: string;
}

interface JobHistoryPanelProps {
  /**
   * The Dashboard's History tab: this machine's runs only, so neither a machine picker nor a machine
   * column, and a link to the Work Manager for every machine. Absent: the Work Manager itself.
   */
  dashboardMachine?: MachineFilter;
  /** Work Manager: the machine filter it opens with (Prepare Job File ▾); all machines when absent */
  initialMachine?: MachineFilter;
}

/**
 * Every local send, newest first. Repeated sends of one source collapse into a group; a run's Details
 * show its times and result, and resend or delete it. Shown by File → Work Manager… for all machines
 * (or one, picked) and by a Dashboard's History tab for its machine.
 */
const JobHistoryPanel = ({ dashboardMachine, initialMachine }: JobHistoryPanelProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.job_history;
  const { historyOff, limit, loadState, records, refresh } = useJobHistory();
  const isDashboard = Boolean(dashboardMachine);
  const [pickedMachine, setPickedMachine] = useState<null | string>(initialMachine?.key ?? null);
  const machineKey = dashboardMachine ? dashboardMachine.key : pickedMachine;
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [detailsId, setDetailsId] = useState<null | string>(null);
  const [page, setPage] = useState(1);
  // a Dashboard's History tab and the Work Manager can both be open over the same records
  const idPrefix = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const lastDetailsTrigger = useRef<null | string>(null);

  // the Work Manager opens on its heading; a tab leaves the focus on the tab the user chose
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const machines = useMemo(() => getKnownMachines(records), [records]);
  const groups = useMemo(() => groupRecords(records, machineKey), [machineKey, records]);
  const finishedCount = useMemo(
    () => records.filter(({ staged, status }) => !staged && isFinished(status)).length,
    [records],
  );
  const details = detailsId ? (records.find(({ id }) => id === detailsId) ?? null) : null;

  // back from Details: the row that opened them gets the focus again
  useEffect(() => {
    if (detailsId || !lastDetailsTrigger.current) return;

    document.getElementById(lastDetailsTrigger.current)?.focus();
    lastDetailsTrigger.current = null;
  }, [detailsId]);

  const machineOptions = [
    { label: t.all_machines, value: ALL },
    ...machines.map((machine) => ({ label: getMachineLabel(machine, machines), value: getMachineKey(machine) })),
    // opened for a machine with no history yet: it still filters to it
    ...(initialMachine && !machines.some((machine) => getMachineKey(machine) === initialMachine.key)
      ? [{ label: initialMachine.name, value: initialMachine.key }]
      : []),
  ];

  const scope = isWeb() ? t.saved_browser : t.saved_computer;
  const scopeLine = historyOff ? t.history_off : `${scope} · ${finishedCount}/${limit}`;

  const detailsTriggerId = (record: JobRecord) => `${idPrefix}-details-${record.id}`;

  const openDetails = (record: JobRecord) => {
    lastDetailsTrigger.current = detailsTriggerId(record);
    setDetailsId(record.id);
  };

  const toggleGroup = (key: string) =>
    setExpanded((previous) => {
      const next = new Set(previous);

      if (next.has(key)) next.delete(key);
      else next.add(key);

      return next;
    });

  const renderRun = (record: JobRecord, { child = false, showName = true } = {}) => {
    const time = record.sentAt ?? record.attemptedAt;

    return (
      <div className={classNames(styles.row, { [styles.child]: child })} key={record.id}>
        <div className={styles.job}>
          {showName && <span className={styles.name}>{getDisplayName(record.name, lang)}</span>}
          <LayerStrip layers={record.layers} />
        </div>
        {!isDashboard && <span className={styles.machine}>{getMachineLabel(record.machine, machines)}</span>}
        <span className={styles.time}>
          {record.sentAt ? '' : `${t.attempted} `}
          {formatDateTime(time)}
        </span>
        <span className={styles.result}>{getStatusLabel(record, lang)}</span>
        <span className={styles.actions}>
          <Button id={detailsTriggerId(record)} onClick={() => openDetails(record)} size="small">
            {t.details}
          </Button>
          <Button onClick={() => showResendPreview({ fromHistory: true, recordId: record.id })} size="small">
            {t.resend}
          </Button>
        </span>
      </div>
    );
  };

  const renderGroup = (group: JobGroup) => {
    if (group.runs.length === 1) return <List.Item className={styles.item}>{renderRun(group.latest)}</List.Item>;

    const isExpanded = expanded.has(group.key);

    return (
      <List.Item className={classNames(styles.item, styles.group)}>
        <button
          aria-expanded={isExpanded}
          className={classNames(styles.row, styles['group-row'])}
          onClick={() => toggleGroup(group.key)}
          type="button"
        >
          <span className={styles.job}>
            {isExpanded ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />}
            <span className={styles.name}>{getDisplayName(group.latest.name, lang)}</span>
          </span>
          {!isDashboard && <span className={styles.machine}>{getMachineLabel(group.latest.machine, machines)}</span>}
          <span className={styles.time}>{formatDateTime(group.latest.sentAt ?? group.latest.attemptedAt)}</span>
          <span className={styles.result}>{formatCount(group.runs.length, 'run_count', lang)}</span>
          <span className={styles.actions} />
        </button>
        {isExpanded && (
          <div className={styles.children} role="group">
            {group.runs.map((run) => renderRun(run, { child: true, showName: false }))}
          </div>
        )}
      </List.Item>
    );
  };

  const renderList = () => {
    if (loadState === 'error' || loadState === 'unavailable') {
      // a read failure is never shown as an empty history
      return (
        <div className={styles.notice} role="alert">
          <p>{t.load_failed}</p>
          <Button onClick={() => void refresh()}>{lang.alert.retry}</Button>
        </div>
      );
    }

    if (loadState !== 'ready') {
      return (
        <div className={styles.notice} role="status">
          <Spin size="small" /> {t.loading_history}
        </div>
      );
    }

    if (groups.length === 0) {
      const first = machineKey ? t.empty_machine : isWeb() ? t.empty_browser : t.empty_computer;

      return (
        <div className={classNames(styles.notice, styles.empty)} role="status">
          {isDashboard && (
            <span aria-hidden className={styles.plate}>
              <MachineMenuIcons.History />
            </span>
          )}
          <p>{first}</p>
          {historyOff ? (
            // nothing will appear while history is off: the way to turn it back on, not a false promise
            <Button className={styles.link} onClick={() => void openRetentionSetting()} type="link">
              {t.finished_jobs_to_keep}
            </Button>
          ) : (
            <p>{t.empty_hint}</p>
          )}
        </div>
      );
    }

    return (
      <>
        <div aria-hidden className={classNames(styles.row, styles.header)}>
          <span className={styles.job}>{t.job}</span>
          {!isDashboard && <span className={styles.machine}>{t.machine}</span>}
          <span className={styles.time}>{t.sent}</span>
          <span className={styles.result}>{t.result}</span>
          <span className={styles.actions} />
        </div>
        <List
          className={styles.list}
          dataSource={groups}
          pagination={
            groups.length > PAGE_SIZE
              ? { current: page, hideOnSinglePage: true, onChange: setPage, pageSize: PAGE_SIZE, size: 'small' }
              : false
          }
          renderItem={renderGroup}
          rowKey="key"
        />
      </>
    );
  };

  return (
    <div className={classNames(styles.container, { [styles.dashboard]: isDashboard })}>
      {isDashboard ? (
        <div className={styles.toolbar}>
          <span className={styles.scope}>{scopeLine}</span>
          <Button className={styles.link} onClick={() => void openJobHistory()} size="small" type="link">
            {t.work_manager_menu}
          </Button>
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <h2 className={styles.heading} id={HISTORY_HEADING_ID} ref={headingRef} tabIndex={-1}>
              {t.job_history}
            </h2>
            <label className={styles.filter}>
              <span>{t.machine}</span>
              <Select
                aria-label={t.machine}
                className={styles.select}
                onChange={(value: string) => {
                  setPickedMachine(value === ALL ? null : value);
                  setPage(1);
                }}
                options={machineOptions}
                popupMatchSelectWidth={false}
                value={machineKey ?? ALL}
              />
            </label>
          </div>
          <div className={styles.scope}>{scopeLine}</div>
        </>
      )}
      <div className={styles.body}>
        {details ? (
          <JobDetails knownMachines={machines} onBack={() => setDetailsId(null)} record={details} />
        ) : detailsId ? (
          // deleted or evicted, here or in another tab
          <div className={styles.notice} role="status">
            <p>{t.last_job_removed}</p>
            <Button onClick={() => setDetailsId(null)}>{lang.global.back}</Button>
          </div>
        ) : (
          renderList()
        )}
      </div>
    </div>
  );
};

export default JobHistoryPanel;

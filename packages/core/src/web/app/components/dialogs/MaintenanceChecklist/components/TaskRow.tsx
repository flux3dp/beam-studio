import type { ReactNode } from 'react';
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';

import { CheckOutlined, InfoCircleOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { Button, Popover, Select, Space, Spin } from 'antd';
import classNames from 'classnames';
import dayjs from 'dayjs';

import type { MaintenanceTask, MaterialKey } from '@core/app/constants/maintenance';
import { popConfetti } from '@core/helpers/confetti';
import type { MaintenanceStatus } from '@core/helpers/maintenance/dueStatus';
import { evaluateTask, formatCadence, nextDue } from '@core/helpers/maintenance/dueStatus';
import type { MachineUsage, TaskRecord, TaskResult } from '@core/helpers/maintenance/records';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import { taskIcon } from '../taskIcon';
import { useMaintenanceActions } from '../useMaintenanceActions';
import { useMaintenanceStore } from '../useMaintenanceStore';
import type { Selection } from '../utils';
import { formatDueReasons, formatShortDate } from '../utils';

import styles from './TaskRow.module.scss';

const OpticalGuide = lazy(() => import('../optical'));

/** Status dot color modifiers (paired with `.dot`). */
const DOT_CLASS: Record<MaintenanceStatus, string> = {
  duesoon: styles.dueSoon,
  never: styles.never,
  ok: styles.upToDate,
  overdue: styles.overdue,
};

/** How long the status dot stays in its "pop" animation after a successful mark. */
const POP_MS = 600;

interface Props {
  inspection?: Selection;
  material: MaterialKey;
  record: TaskRecord | undefined;
  status: MaintenanceStatus;
  task: MaintenanceTask;
  /** The machine's observed usage, which usage-based rows are due on. */
  usage?: MachineUsage;
}

/** Text color of a due/status label. */
const DUE_CLASS: Record<MaintenanceStatus, string> = {
  duesoon: styles.dueSoon,
  never: styles.never,
  ok: styles.ok,
  overdue: styles.overdue,
};

const TaskRow = ({ inspection, material, record, status, task, usage }: Props): ReactNode => {
  const lang = useI18n();
  const t = lang.maintenance;
  const { markTask, setMaterial } = useMaintenanceActions();
  const { keyPoints, name } = t.tasks[task.langKey];
  const { cadence } = task;
  const showGuide = useMaintenanceStore((state) => !!inspection && state.guide?.key === inspection.key);
  const setGuide = useMaintenanceStore((state) => state.setGuide);
  const [popped, setPopped] = useState(false);
  const popTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(popTimer.current), []);

  // Marks the task, then plays this row's local success feedback (confetti + dot pop).
  const handleMark = (result: TaskResult, event: React.MouseEvent): void => {
    markTask(task, result);

    if (result === 'fail') return;

    popConfetti(event.clientX, event.clientY);
    setPopped(true);
    clearTimeout(popTimer.current);
    popTimer.current = setTimeout(() => setPopped(false), POP_MS);
  };

  const tooltip = (
    <div className={styles.detail}>
      <div>{keyPoints}</div>
      {task.helpUrl && (
        <Button className={styles.guideLink} onClick={() => browser.open(task.helpUrl!)} type="link">
          {t.actions.open_guide}
        </Button>
      )}
    </div>
  );

  const cadenceNode =
    cadence.kind === 'time_by_material' ? (
      <>
        <Select
          aria-label={t.cadence.by_material}
          className={styles.materialSelect}
          onChange={setMaterial}
          options={[
            { label: t.materials.wood, value: 'wood' },
            { label: t.materials.acrylic, value: 'acrylic' },
            { label: t.materials.leather, value: 'leather' },
            { label: t.materials.paper, value: 'paper' },
          ]}
          size="small"
          value={material}
        />
        <span className={styles.sep}>·</span>
        <span>{formatCadence({ ...cadence.map[material], kind: 'time' }, t.cadence)}</span>
      </>
    ) : (
      <span>{formatCadence(cadence, t.cadence)}</span>
    );

  const lastText = record?.lastDoneAt
    ? `${t.status.last} ${formatShortDate(dayjs(record.lastDoneAt))}`
    : t.status.not_logged;

  const nextDueText = (): string => {
    const due = nextDue(record, task, material);

    return due ? formatShortDate(due) : '';
  };

  // usage rows say which event they wait for, never a fabricated date (Phase 2 PRD §8.2)
  const { reasons } = evaluateTask(record, task, material, usage);

  let dueNode: React.JSX.Element;

  if (task.actionType === 'passfail') {
    const colorClass =
      record?.lastResult === 'pass' ? styles.ok : record?.lastResult === 'fail' ? styles.overdue : styles.muted;
    const text = record?.lastResult
      ? record.lastResult === 'pass'
        ? t.status.healthy
        : t.status.replace_tube
      : t.status.not_checked;

    dueNode = <span className={classNames(styles.due, colorClass)}>{text}</span>;
  } else if (cadence.kind === 'condition') {
    const checked = Boolean(record?.lastDoneAt || record?.lastResult);

    dueNode = (
      <span className={classNames(styles.due, checked ? styles.ok : styles.muted)}>
        {checked ? t.status.checked : t.status.not_checked}
      </span>
    );
  } else if (reasons.length > 0) {
    dueNode = (
      <span className={classNames(styles.due, DUE_CLASS[status])}>
        {formatDueReasons(reasons, lang.maintenance_usage)}
      </span>
    );
  } else if (status === 'overdue') {
    dueNode = <span className={classNames(styles.due, styles.overdue)}>{t.status.overdue}</span>;
  } else if (status === 'never') {
    dueNode = <span className={classNames(styles.due, styles.never)}>{t.status.never_done}</span>;
  } else {
    dueNode = (
      <span className={classNames(styles.due, status === 'duesoon' ? styles.dueSoon : styles.ok)}>
        {`${status === 'duesoon' ? t.status.due : t.status.next} ${nextDueText()}`}
      </span>
    );
  }

  const action =
    task.actionType === 'passfail' ? (
      <Space size={8}>
        <Button ghost onClick={(e) => handleMark('pass', e)} type="primary">
          {t.actions.pass}
        </Button>
        <Button danger onClick={(e) => handleMark('fail', e)}>
          {t.actions.fail}
        </Button>
      </Space>
    ) : (
      <Button
        icon={<CheckOutlined />}
        onClick={(e) => handleMark(task.actionType === 'check' ? 'checked' : 'done', e)}
        type={status === 'overdue' && !inspection ? 'primary' : 'default'}
      >
        {task.actionType === 'check' ? t.actions.checked : t.actions.done}
      </Button>
    );

  return (
    <div className={styles.row}>
      <img alt="" className={styles.art} draggable={false} src={taskIcon(task.langKey)} />
      <div className={styles.info}>
        <div className={styles.name}>
          <span>{name}</span>
          {task.essential && <span className={styles.ess}>{t.essential}</span>}
          <Popover content={tooltip} title={name} trigger={['click', 'hover']}>
            <button aria-label={`${name} · ${t.actions.open_guide}`} className={styles.infoIcon} type="button">
              <InfoCircleOutlined />
            </button>
          </Popover>
        </div>
        <div className={styles.meta}>
          {cadenceNode}
          {record?.lastDoneAt && (
            <>
              <span className={styles.sep}>·</span>
              <span>{lastText}</span>
            </>
          )}
        </div>
      </div>
      <div className={styles.state}>
        <span className={classNames(styles.dot, DOT_CLASS[status], { [styles.pop]: popped })} />
        {dueNode}
      </div>
      <div className={styles.act}>
        {inspection && (
          <Button icon={<PlayCircleOutlined aria-hidden="true" />} onClick={() => setGuide(inspection)} type="primary">
            {t.actions.run}
          </Button>
        )}
        {action}
      </div>
      {inspection && showGuide && (
        <Suspense fallback={<Spin fullscreen />}>
          <OpticalGuide
            onClose={() => setGuide()}
            onComplete={() => {
              markTask(task, 'done');
              setGuide();
            }}
            selection={inspection}
          />
        </Suspense>
      )}
    </div>
  );
};

export default TaskRow;

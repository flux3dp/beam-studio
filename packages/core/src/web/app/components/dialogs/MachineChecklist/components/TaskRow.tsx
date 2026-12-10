import React, { useId } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import type { ChecklistTask, TaskStatus } from '@core/helpers/machineChecklist/types';
import useI18n from '@core/helpers/useI18n';

import type { ChecklistMachine } from '../useChecklistMachine';
import type { PrimaryActionState } from '../utils/rowState';

import styles from './TaskRow.module.scss';

export interface TaskRowProps {
  machine: ChecklistMachine;
  onPrimary: () => void;
  onReviewed?: () => void;
  onStatusChange: (status: TaskStatus) => void;
  primary: PrimaryActionState;
  status: TaskStatus;
  task: ChecklistTask;
  /** The decision is kept for this session only: writing it failed */
  unsaved: boolean;
}

const TaskRow = ({
  machine,
  onPrimary,
  onReviewed,
  onStatusChange,
  primary,
  status,
  task,
  unsaved,
}: TaskRowProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.machine_checklist;
  const titleId = useId();
  const reasonId = useId();

  const title = match(task)
    .with('camera-basic', () => t.tasks.camera_basic)
    .with('test-engraving', () => t.tasks.test_engraving)
    .with('maintenance-review', () => t.tasks.maintenance_review)
    .exhaustive();
  // the destinations keep their own labels; the test-engraving steps are this checklist's own panel
  const primaryLabel = match(task)
    .with('camera-basic', () => lang.topbar.menu.calibrate_beambox_camera)
    .with('test-engraving', () => (primary.firstProject ? lang.first_project_guide.title_make : t.view_steps))
    .with('maintenance-review', () => t.open_checklist)
    .exhaustive();
  const reason = primary.reason
    ? match(primary.reason)
        .with('computer_only', () => t.computer_only)
        .with('looking_for', () => sprintf(t.looking_for, { machine: machine.name }))
        .with('offline', () => sprintf(t.offline, { machine: machine.name }))
        .with('maintenance_offline', () => t.maintenance_offline)
        .exhaustive()
    : undefined;

  return (
    <li aria-labelledby={titleId} className={styles.row} data-task={task}>
      <div className={styles.head}>
        <span className={styles.title} id={titleId}>
          {title}
        </span>
        <span className={classNames(styles.status, styles[status])} data-testid={`status-${task}`}>
          {t.status[status]}
          {unsaved && <span className={styles.unsaved}> · {t.not_saved}</span>}
        </span>
      </div>
      {reason && (
        <div className={styles.reason} id={reasonId}>
          {reason}
        </div>
      )}
      <div className={styles.actions}>
        <Button
          aria-describedby={reason ? reasonId : undefined}
          data-focus-target={task}
          disabled={!primary.available}
          onClick={onPrimary}
          type={status === 'todo' && !onReviewed ? 'primary' : 'default'}
        >
          {primaryLabel}
        </Button>
        {onReviewed && status !== 'done' && (
          <Button onClick={onReviewed} type="primary">
            {t.i_reviewed_checklist}
          </Button>
        )}
        {status === 'todo' ? (
          <>
            <Button
              aria-describedby={titleId}
              data-focus-target={`${task}:status`}
              onClick={() => onStatusChange('done')}
            >
              {t.already_done}
            </Button>
            <Button aria-describedby={titleId} onClick={() => onStatusChange('skipped')} type="text">
              {t.skip}
            </Button>
          </>
        ) : (
          <Button
            aria-describedby={titleId}
            data-focus-target={`${task}:status`}
            onClick={() => onStatusChange('todo')}
            type="text"
          >
            {t.mark_todo}
          </Button>
        )}
      </div>
    </li>
  );
};

export default TaskRow;

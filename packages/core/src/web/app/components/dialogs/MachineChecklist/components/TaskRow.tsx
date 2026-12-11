import React, { useId, useState } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import type { ChecklistTask, TaskStatus } from '@core/helpers/machineChecklist/types';
import useI18n from '@core/helpers/useI18n';

import type { ChecklistMachine } from '../useChecklistMachine';
import type { PrimaryActionState } from '../utils/rowState';

import CheckMedallion from './CheckMedallion';
import styles from './TaskRow.module.scss';
import TaskTile from './TaskTile';

export interface TaskRowProps {
  machine: ChecklistMachine;
  onPrimary: () => void;
  /**
   * The test-engraving row of a machine that makes the example: reading the guide, offered beside
   * the primary action (the reading link of View steps covers the other machines)
   */
  onReadGuide?: () => void;
  onReviewed?: () => void;
  onStatusChange: (status: TaskStatus) => void;
  primary: PrimaryActionState;
  status: TaskStatus;
  task: ChecklistTask;
  /** The decision is kept for this session only: writing it failed */
  unsaved: boolean;
}

/**
 * One task: its glyph on a tinted tile, the title, the status spelled out (a saved Done also gets the
 * large check), why the action is unavailable if it is, and the actions, wrapping under the title.
 */
const TaskRow = ({
  machine,
  onPrimary,
  onReadGuide,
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
  // marked Done by this row's own Already done or I've reviewed: the check settles in once, when saved
  const [isSettling, setIsSettling] = useState(false);
  const [shown, setShown] = useState({ key: machine.key, status });

  if (shown.key !== machine.key || shown.status !== status) {
    setShown({ key: machine.key, status });

    // a Done taken back (here or from another tab), or another machine's list: nothing to celebrate
    if (shown.key !== machine.key || shown.status === 'done') setIsSettling(false);
  }

  const markDone = (change: () => void) => {
    setIsSettling(true);
    change();
  };

  const title = match(task)
    .with('camera-basic', () => t.tasks.camera_basic)
    .with('test-engraving', () => t.tasks.test_engraving)
    .with('maintenance-review', () => t.tasks.maintenance_review)
    .exhaustive();
  // the destinations keep their own labels; the test-engraving steps are this checklist's own panel
  const primaryLabel = match(task)
    .with('camera-basic', () => lang.topbar.menu.calibrate_beambox_camera)
    .with('test-engraving', () => (primary.firstProject ? lang.first_project_guide.make_example : t.view_steps))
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
    <li aria-labelledby={titleId} className={classNames(styles.row, styles[status])} data-task={task}>
      <TaskTile isMuted={status === 'skipped'} task={task} />
      <div className={styles.main}>
        <div className={styles.head}>
          <span className={styles.title} id={titleId}>
            {title}
          </span>
          <span className={classNames(styles.status, styles[status])} data-testid={`status-${task}`}>
            {/* kept in place when empty, so the title never moves when the check arrives */}
            <span className={styles.badge}>
              {status === 'done' && !unsaved && <CheckMedallion settle={isSettling} />}
            </span>
            <span>
              {t.status[status]}
              {unsaved && <span className={styles.unsaved}> · {t.not_saved}</span>}
            </span>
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
          {onReadGuide && <Button onClick={onReadGuide}>{lang.first_project_guide.title_read}</Button>}
          {onReviewed && status !== 'done' && (
            <Button onClick={() => markDone(onReviewed)} type="primary">
              {t.i_reviewed_checklist}
            </Button>
          )}
          {status === 'todo' ? (
            <>
              <Button
                aria-describedby={titleId}
                data-focus-target={`${task}:status`}
                onClick={() => markDone(() => onStatusChange('done'))}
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
      </div>
    </li>
  );
};

export default TaskRow;

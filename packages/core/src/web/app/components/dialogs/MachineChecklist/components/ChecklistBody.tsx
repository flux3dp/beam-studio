import React, { useState } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { useIsMobile } from '@core/app/stores/screenStore';
import { retryUnsavedProgress, setTaskStatus, useMachineProgressStore } from '@core/helpers/machineChecklist/progress';
import type { ChecklistTask, TaskStatus } from '@core/helpers/machineChecklist/types';
import useI18n from '@core/helpers/useI18n';

import { launchCalibration, makeFirstProject, openMaintenanceReview, readFirstProjectGuide } from '../actions';
import { showMachineChecklist } from '../showMachineChecklist';
import { machineLabel, useChecklistMachine, useLiveChecklistDevices } from '../useChecklistMachine';
import { useMachineChecklistStore } from '../useMachineChecklistStore';
import { countRows, getChecklistRows } from '../utils/rows';
import { getPrimaryActionState } from '../utils/rowState';

import styles from './ChecklistBody.module.scss';
import CheckMedallion from './CheckMedallion';
import MachineHeader from './MachineHeader';
import TaskRow from './TaskRow';
import TestEngravingSteps from './TestEngravingSteps';

interface ChecklistBodyProps {
  machineKey: string;
}

const ROWS_ID = 'machine-checklist-rows';

/** One machine's list: identity and switcher, totals, the applicable rows, and the reading panel. */
const ChecklistBody = ({ machineKey }: ChecklistBodyProps): React.JSX.Element => {
  const t = useI18n().machine_checklist;
  const isMobile = useIsMobile();
  const liveDevices = useLiveChecklistDevices();
  const machine = useChecklistMachine(machineKey, liveDevices);
  const announce = useMachineChecklistStore((state) => state.announce);
  const expanded = useMachineChecklistStore((state) => state.expanded);
  const reviewOffered = useMachineChecklistStore((state) => Boolean(state.reviewOffered[machineKey]));
  const setExpanded = useMachineChecklistStore((state) => state.setExpanded);
  const setFocusTarget = useMachineChecklistStore((state) => state.setFocusTarget);
  const setView = useMachineChecklistStore((state) => state.setView);
  const view = useMachineChecklistStore((state) => state.view);
  const data = useMachineProgressStore((state) => state.data);
  const unsaved = useMachineProgressStore((state) => state.unsaved);
  const saveFailed = useMachineProgressStore((state) => state.saveFailed);

  const rows = getChecklistRows(machineKey, machine.model, data, unsaved);
  const isComplete = rows.length > 0 && rows.every(({ status }) => status !== 'todo');
  const isCollapsed = isComplete && !expanded;
  // the collapsed list of a machine whose every row is a saved Done carries the large check
  const isAllDone = isCollapsed && rows.every(({ status, unsaved: isUnsaved }) => status === 'done' && !isUnsaved);
  // the machine whose list the user's own last decision just collapsed: its check settles in once
  const [settlingFor, setSettlingFor] = useState<string>();

  if (settlingFor && (!isCollapsed || settlingFor !== machineKey)) setSettlingFor(undefined);

  const taskTitle = (task: ChecklistTask) =>
    match(task)
      .with('camera-basic', () => t.tasks.camera_basic)
      .with('test-engraving', () => t.tasks.test_engraving)
      .with('maintenance-review', () => t.tasks.maintenance_review)
      .exhaustive();

  /**
   * @param fromRow the change came from a control of the row, which the new status unmounts: focus
   * goes to the status control the row shows instead (the row's primary action may be disabled)
   */
  const changeStatus = (task: ChecklistTask, status: TaskStatus, { fromRow = true } = {}) => {
    setTaskStatus(machineKey, task, status);
    announce(sprintf(t.announce_status, { status: t.status[status], task: taskTitle(task) }));

    const willComplete = rows.every((row) => (row.task === task ? status : row.status) !== 'todo');

    if (willComplete && !isComplete) {
      // the last open row closes the list; focus goes to the control that shows it again
      setSettlingFor(machineKey);
      setExpanded(false);
      setFocusTarget('show-steps');
    } else {
      setFocusTarget(fromRow ? `${task}:status` : task);
    }
  };

  const handlePrimary = (task: ChecklistTask) => {
    const state = getPrimaryActionState(task, machine, { isMobile });

    if (!state.available) return;

    match(task)
      .with('camera-basic', () => {
        if (machine.liveDevice) launchCalibration(machineKey, machine.liveDevice);
      })
      .with('test-engraving', () => {
        if (state.firstProject) makeFirstProject(machine);
        else setView('test-steps', 'test-steps');
      })
      .with('maintenance-review', () => {
        if (state.maintenanceKey) openMaintenanceReview(machineKey, state.maintenanceKey);
      })
      .exhaustive();
  };

  const changeMachine = (nextKey: string) => {
    if (nextKey === machineKey) return;

    const live = liveDevices.get(nextKey);
    const stored = data.machines[nextKey]?.identity;
    const counts = countRows(getChecklistRows(nextKey, live?.model ?? stored?.model, data, unsaved));

    showMachineChecklist(nextKey);
    // the new name first, then its count
    announce([live?.name ?? stored?.name, sprintf(t.summary, counts)].filter(Boolean).join(' · '));
  };

  if (view === 'test-steps') {
    return (
      <TestEngravingSteps
        machine={machine}
        onBack={() => setView('list', 'test-engraving')}
        onConfirm={() => {
          changeStatus('test-engraving', 'done', { fromRow: false });
          setView('list', useMachineChecklistStore.getState().focusTarget);
        }}
        onReadGuide={() => readFirstProjectGuide(machine)}
      />
    );
  }

  return (
    <div className={styles.body}>
      <MachineHeader liveDevices={liveDevices} machine={machine} onChange={changeMachine} />
      <div className={classNames(styles.summary, { [styles.complete]: isAllDone })}>
        {isAllDone && <CheckMedallion settle={settlingFor === machineKey} />}
        <span className={styles.counts} data-testid="checklist-summary">
          {sprintf(t.summary, countRows(rows))}
        </span>
        {isComplete && (
          <Button
            aria-controls={isCollapsed ? undefined : ROWS_ID}
            aria-expanded={!isCollapsed}
            data-focus-target="show-steps"
            onClick={() => setExpanded(isCollapsed)}
            size="small"
            type="link"
          >
            {isCollapsed ? t.show_steps : t.hide_steps}
          </Button>
        )}
      </div>
      {saveFailed && (
        <div className={styles.error} role="alert">
          <span>{t.save_failed}</span>
          <Button onClick={() => retryUnsavedProgress()} size="small">
            {t.retry}
          </Button>
        </div>
      )}
      {rows.length === 0 && <div className={styles.empty}>{t.no_steps}</div>}
      {!isCollapsed && rows.length > 0 && (
        <ul aria-label={machineLabel(machine)} className={styles.rows} id={ROWS_ID}>
          {rows.map(({ status, task, unsaved: isUnsaved }) => {
            const primary = getPrimaryActionState(task, machine, { isMobile });

            return (
              <TaskRow
                key={task}
                machine={machine}
                onPrimary={() => handlePrimary(task)}
                // beside Engrave the example, the same machine's guide can always just be read
                onReadGuide={primary.firstProject ? () => readFirstProjectGuide(machine) : undefined}
                onReviewed={
                  task === 'maintenance-review' && reviewOffered
                    ? () => changeStatus('maintenance-review', 'done')
                    : undefined
                }
                onStatusChange={(status) => changeStatus(task, status)}
                primary={primary}
                status={status}
                task={task}
                unsaved={isUnsaved}
              />
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default ChecklistBody;

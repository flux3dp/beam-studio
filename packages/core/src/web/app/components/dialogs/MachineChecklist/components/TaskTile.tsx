import React from 'react';

import classNames from 'classnames';
import { match } from 'ts-pattern';

import MachineChecklistIcons from '@core/app/icons/machine-checklist/MachineChecklistIcons';
import type { ChecklistTask } from '@core/helpers/machineChecklist/types';

import styles from './TaskTile.module.scss';

interface TaskTileProps {
  /** A skipped task keeps its glyph, muted */
  isMuted?: boolean;
  task: ChecklistTask;
}

/** The task's own glyph on its tinted 40 px tile. Decoration: the title beside it names the task. */
const TaskTile = ({ isMuted = false, task }: TaskTileProps): React.JSX.Element => {
  const Icon = match(task)
    .with('camera-basic', () => MachineChecklistIcons.CameraBasic)
    .with('test-engraving', () => MachineChecklistIcons.TestEngraving)
    .with('maintenance-review', () => MachineChecklistIcons.MaintenanceReview)
    .exhaustive();

  return (
    <span
      aria-hidden
      className={classNames(styles.tile, styles[task], { [styles.muted]: isMuted })}
      data-testid={`tile-${task}`}
    >
      <Icon focusable="false" />
    </span>
  );
};

export default TaskTile;

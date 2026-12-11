/**
 * Local, per-machine "getting started" progress (machine-newcomer-checklist PRD §8). One record per
 * physical machine, keyed by a meaningful serial or, failing that, a namespaced genuine UUID. Nothing
 * here is an attestation of machine readiness: it records what the operator decided and the few
 * results Beam Studio observed (a calibration that reported success, a guided project the operator
 * confirmed).
 */

/** In the order the list shows them: the first piece first, then the camera, then maintenance */
export const CHECKLIST_TASKS = ['test-engraving', 'camera-basic', 'maintenance-review'] as const;

export type ChecklistTask = (typeof CHECKLIST_TASKS)[number];

/** A missing decision means To do; resetting to To do writes an explicit `todo` decision. */
export type TaskStatus = 'done' | 'skipped' | 'todo';

/**
 * Who set the decision: the operator in the checklist, a calibration launched from Beam Studio that
 * reported success, or the first project guide after the operator confirmed the piece.
 */
export type TaskSource = 'calibration-result' | 'first-project' | 'operator';

export interface TaskDecision {
  /** ISO time of the decision */
  at: string;
  /** Per-task revision: every write bumps it, so a stale automatic result can be told from a newer edit. */
  rev: number;
  source: TaskSource;
  status: TaskStatus;
}

/** Last known name and model, for reading the list while the machine is offline. No address, no login. */
export interface MachineIdentity {
  model?: string;
  name?: string;
}

export interface MachineProgress {
  identity: MachineIdentity;
  tasks: Partial<Record<ChecklistTask, TaskDecision>>;
}

export interface MachineOnboardingData {
  /** `uuid:<uuid>` → the serial key it was promoted to, so late writes made under the UUID still land. */
  aliases: Record<string, string>;
  /** The one-time first-editor link: pending after first-run setup, consumed when shown or dismissed. */
  firstLink?: 'consumed' | 'pending';
  /** The checklist last opened on this profile, for Help when no machine is selected. */
  lastOpened?: string;
  machines: Record<string, MachineProgress>;
  v: 1;
}

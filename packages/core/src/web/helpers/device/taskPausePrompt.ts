import Alert from '@core/app/actions/alert-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import DeviceConstants from '@core/app/constants/device-constants';
import DeviceErrorHandler from '@core/helpers/device-error-handler';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

export const TASK_PAUSED_ALERT_ID = 'device-task-paused';

/** After Stop/Resume is pressed, the machine may still report the old pause for a poll or two. */
const ACTION_GRACE_MS = 3000;

const { PAUSED, PAUSED_FROM_RUNNING, PAUSED_FROM_STARTING } = DeviceConstants.status;

/**
 * Paused with an error means the player stopped to ask the user something (air assist below 50%,
 * filter expired, probe showed, door opened…) and waits for resume or abort, the same states the
 * monitor offers Stop / Resume for. Anything else that carries an error cannot go on.
 */
const resumablePauseStates: ReadonlyArray<number> = [PAUSED, PAUSED_FROM_STARTING, PAUSED_FROM_RUNNING];

export const toErrorList = (error: unknown): string[] => {
  if (!error) return [];

  return (Array.isArray(error) ? error : [error]).filter((e): e is string => typeof e === 'string' && e.length > 0);
};

export const isResumablePause = (stId: number, error: string[]): boolean =>
  resumablePauseStates.includes(stId) && error.length > 0;

export const hasFireWarning = (error: string[]): boolean =>
  error.includes('FIRE_DETECTED') || error.includes('HARDWARE_ERROR_FIRE_DETECTED');

const AIR_ASSIST_WARNING = ['HARDWARE_ERROR', 'AIR_ASSIST_OUT_OF_RANGE'];

/** The player paused before starting only because the task's air assist is below 50%. */
export const isAirAssistWarningOnly = (error: string[]): boolean =>
  error.length === AIR_ASSIST_WARNING.length && AIR_ASSIST_WARNING.every((e, i) => error[i] === e);

type MonitorKey = keyof typeof i18n.lang.monitor;

/** Category keys the firmware puts in front of the error details. */
const ERROR_HEADERS: ReadonlyArray<string> = ['HARDWARE_ERROR', 'USER_OPERATION'];

/**
 * Split a firmware error list into one list per category. The list accumulates (player
 * `status.h`), so a category key can show up again mid-list, e.g. `HARDWARE_ERROR,
 * AIR_ASSIST_OUT_OF_RANGE, HARDWARE_ERROR, DOOR_OPENED` or `USER_OPERATION, ROTARY_PAUSE,
 * HARDWARE_ERROR, DOOR_OPENED`, and some details come with no category at all (a limit switch alone
 * reports just `LIMIT_SWITCH_TRIGGERED`); those count as hardware errors.
 */
const splitErrorGroups = (error: string[]): string[][] => {
  const groups: string[][] = [];

  error.forEach((key) => {
    if (ERROR_HEADERS.includes(key)) groups.push([key]);
    else if (groups.length === 0) groups.push(['', key]);
    else groups.at(-1)!.push(key);
  });

  return groups;
};

/** Messages for one category: the longest known key from each detail on, e.g. a sub key plus detail. */
const translateErrorGroup = ([header, ...details]: string[]): string[] => {
  const main = header || 'HARDWARE_ERROR';
  const { monitor } = i18n.lang;
  const messages: string[] = [];

  for (let i = 0; i < details.length; ) {
    let next = i + 1;
    let message: string | undefined;

    for (let j = details.length; j > i && !message; j -= 1) {
      message = monitor[[main, ...details.slice(i, j)].join('_') as MonitorKey] as string | undefined;
      next = j;
    }

    // firmware may report the same detail under another category, as DeviceErrorHandler does
    message ??= monitor[`HARDWARE_ERROR_${details[i]}` as MonitorKey] as string | undefined;

    if ((!header && /^[A-Z_]+$/.test(details[i])) || details[i].startsWith('HARDWARE_ERROR_')) {
      const direct = monitor[details[i] as MonitorKey];

      if (typeof direct === 'string') message ??= direct;
    }

    if (message) messages.push(message);

    i = message ? next : i + 1;
  }

  // nothing known in this category: fall back to what the monitor would show for it
  return messages.length > 0 ? messages : [DeviceErrorHandler.translate(header ? [header, ...details] : details)];
};

/**
 * DeviceErrorHandler.translate (what the monitor shows) names only the first cause of an accumulated
 * error list. The pause prompt asks the user to act, so translate each cause; a list the monitor
 * already knows as one key, or a single cause, reads the same as in the monitor.
 */
export const translateTaskError = (error: string[]): string => {
  if (error.length === 0) return '';

  const { generic_error: genericError, monitor } = i18n.lang;

  // Leave command responses and unknown codes to the regular translator, without
  // inventing a category for the raw text shown to the operator.
  const taskError = error.some(
    (key) =>
      ERROR_HEADERS.includes(key) ||
      key.startsWith('HARDWARE_ERROR_') ||
      Object.hasOwn(monitor, `HARDWARE_ERROR_${key}`),
  );

  if (
    !taskError ||
    monitor[error.join('_') as MonitorKey] ||
    (genericError[error[0] as keyof typeof genericError] && !hasFireWarning(error))
  ) {
    return DeviceErrorHandler.translate(error);
  }

  const groups = splitErrorGroups(error).filter((group, _, all) => group.length > 1 || all.length === 1);

  const messages = [...new Set(groups.flatMap(translateErrorGroup))];
  // The heading, guide and history all take the first cause. Lead with possible fire,
  // then numbered warnings before unnumbered panel instructions. Keep the firmware order within each.
  const priority = (text: string) => {
    if (text === monitor.HARDWARE_ERROR_FIRE_DETECTED) return 0;

    return /^#\d+/.test(text) ? 1 : 2;
  };

  return messages.sort((a, b) => priority(a) - priority(b)).join('\n\n');
};

export interface TaskPausePrompt {
  /** Close the prompt, e.g. the task was resumed from the machine panel. */
  close: () => void;
  /** Show (or keep showing) the prompt for the pause error the machine reports. */
  show: (error: string[], status?: number) => void;
}

/**
 * The Stop / Resume prompt shown while a machine task is paused on an error. The caller keeps polling
 * the report and calls `show` for every poll in a resumable pause and `close` otherwise, so a task
 * resumed or stopped from the machine panel closes the prompt by itself. A pause on the air assist
 * warning alone is resumed without asking, unless the same pause already asked (see `show`).
 */
export const createTaskPausePrompt = ({
  device,
  onResume,
  onStop,
}: {
  device?: IDeviceInfo;
  onResume: () => Promise<unknown>;
  onStop: () => Promise<unknown>;
}): TaskPausePrompt => {
  let shown: null | { active: boolean; id: string } = null;
  let lastAction: undefined | { at: number; id: string };
  // Whether this pause has already asked the user; reset once the task is no longer paused.
  let hasAsked = false;

  const dismiss = () => {
    if (!shown) return;

    shown = null;
    Alert.popById(TASK_PAUSED_ALERT_ID);
  };

  const close = () => {
    dismiss();
    hasAsked = false;
    lastAction = undefined;
  };

  const runAction = async (id: string, action: () => Promise<unknown>) => {
    shown = null;
    lastAction = { at: Date.now(), id };

    try {
      await action();
    } catch (err) {
      console.error('Failed to control the paused task', err);
    }
  };

  const show = (error: string[], status: number = PAUSED) => {
    if (!isResumablePause(status, error)) {
      close();

      return;
    }

    const id = JSON.stringify([status, ...error]);

    // Suppress only a stale poll of the same pause. A different warning needs immediate attention.
    if (id === shown?.id || (lastAction?.id === id && Date.now() - lastAction.at < ACTION_GRACE_MS)) return;

    lastAction = undefined;

    // Software IGNORE_AIR_ASSIST_WARNING for firmware that does not read the metadata yet: the
    // calibration tasks run with air assist off on purpose, so resume the pause without asking.
    // Only when it is the sole error from the start of the pause; air assist plus e.g. an open door
    // asks, and keeps asking after the firmware clears the door error: the user resumes by hand.
    if (isAirAssistWarningOnly(error) && !hasAsked) {
      void runAction(id, onResume);

      return;
    }

    dismiss();

    const prompt = { active: true, id };
    const whenCurrent = (action: () => Promise<unknown>) => () => {
      if (shown === prompt && prompt.active) return runAction(id, action);
    };

    shown = prompt;
    hasAsked = true;

    const { monitor: tMonitor } = i18n.lang;

    Alert.popUp({
      buttonLabels: [tMonitor.stop, tMonitor.resume],
      callbacks: [whenCurrent(onStop), whenCurrent(onResume)],
      device,
      id: TASK_PAUSED_ALERT_ID,
      machineStatus: status,
      message: translateTaskError(error),
      // Dismissed with Esc: keep the task paused and stop asking about this error; the machine panel
      // can still resume or stop it, and a new error asks again.
      onClose: () => {
        prompt.active = false;
      },
      primaryButtonIndex: 1,
      type:
        error[0] === 'USER_OPERATION' && !hasFireWarning(error)
          ? AlertConstants.SHOW_POPUP_INSTRUCTION
          : AlertConstants.SHOW_POPUP_ERROR,
    });
  };

  return { close, show };
};

/**
 * Tell the user why a machine task failed. A plain abort (Stop here or on the machine) carries no
 * error and is not reported.
 */
export const alertTaskError = (error: unknown): void => {
  const message = error instanceof Error ? error.message : translateTaskError(toErrorList(error));

  if (!message) return;

  Alert.popUpError({ message });
};

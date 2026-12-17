import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import monitorController from '@core/app/actions/monitor-controller';
import { Mode } from '@core/app/constants/monitor-constants';
import { getMachineKey } from '@core/helpers/job-history/format';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import JobHistoryDialog from './JobHistoryDialog';
import { HISTORY_HEADING_ID } from './JobHistoryPanel';
import { getOpenDashboard, getOpenDashboardMachine } from './open';
import ResendPreview from './ResendPreview';

export const HISTORY_DIALOG_ID = 'job-history';
export const RESEND_DIALOG_ID = 'job-history-resend';

const MONITOR_DIALOG_ID = 'monitor';

const restoreFocus = (element: Element | null): void => {
  // after the dialog unmounts; the trigger may be gone with it
  setTimeout(() => {
    if (element instanceof HTMLElement && element.isConnected) element.focus();
  }, 0);
};

const showRunInDashboard = async (device: IDeviceInfo): Promise<void> => {
  popDialogById(HISTORY_DIALOG_ID);

  const dashboard = getOpenDashboard();

  // started from this machine's Dashboard (its History tab or Resend last job…): the run continues
  // there, on the Job tab
  if (isIdExist(MONITOR_DIALOG_ID) && dashboard?.key === getMachineKey(device)) {
    dashboard.showRun();

    return;
  }

  popDialogById(MONITOR_DIALOG_ID);
  await monitorController.showMonitor(device, Mode.WORKING);
};

interface ResendOptions {
  /** opened from a history list (Work Manager or a Dashboard's History tab), which stays open underneath */
  fromHistory?: boolean;
  lastOf?: { key: string; name: string };
  recordId?: string;
}

export const showResendPreview = ({ fromHistory = false, lastOf, recordId }: ResendOptions): void => {
  const trigger = document.activeElement;

  popDialogById(RESEND_DIALOG_ID);

  const close = () => {
    popDialogById(RESEND_DIALOG_ID);
    restoreFocus(trigger);
  };

  addDialogComponent(
    RESEND_DIALOG_ID,
    <ResendPreview
      lastOf={lastOf}
      onBack={fromHistory ? close : undefined}
      onBeforeStart={(record) => {
        // Start points the shared connection at the job's machine: a Dashboard of another one would
        // poll the wrong machine, so it is closed (its machine and job are left alone)
        if (isIdExist(MONITOR_DIALOG_ID) && getOpenDashboardMachine() !== getMachineKey(record.machine)) {
          popDialogById(MONITOR_DIALOG_ID);
        }
      }}
      onClose={close}
      onStarted={(device) => {
        popDialogById(RESEND_DIALOG_ID);
        void showRunInDashboard(device);
      }}
      recordId={recordId}
    />,
  );
};

/** Prepare Job File ▾ and the Dashboard: the last dispatch to this machine */
export const showResendLastJob = (device: Pick<IDeviceInfo, 'name' | 'serial' | 'uuid'>): void =>
  showResendPreview({ lastOf: { key: getMachineKey(device), name: device.name } });

/** File → Work Manager… (all machines) and Prepare Job File ▾ (one machine); a Dashboard has its History tab */
export const showJobHistory = ({
  machine,
  tab,
}: { machine?: Pick<IDeviceInfo, 'name' | 'serial' | 'uuid'>; tab?: 'history' | 'queue' } = {}): void => {
  // an open manager is focused, never opened twice
  if (isIdExist(HISTORY_DIALOG_ID)) {
    document.getElementById(HISTORY_HEADING_ID)?.focus();

    return;
  }

  const trigger = document.activeElement;

  addDialogComponent(
    HISTORY_DIALOG_ID,
    <JobHistoryDialog
      initialMachine={machine ? { key: getMachineKey(machine), name: machine.name } : undefined}
      initialTab={tab}
      onClose={() => {
        popDialogById(HISTORY_DIALOG_ID);
        restoreFocus(trigger);
      }}
      onStarted={showRunInDashboard}
    />,
  );
};

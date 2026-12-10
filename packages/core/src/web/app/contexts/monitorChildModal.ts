import { useEffect } from 'react';

/** Dialogs that belong to the Dashboard (Monitor) and are open on top of it, e.g. the stop and delete questions. */
const openChildModals = new Set<symbol>();

/** Marks one Dashboard dialog as open; call the returned function once it closes. */
export const registerMonitorChildModal = (): (() => void) => {
  const token = Symbol('monitor-child-modal');

  openChildModals.add(token);

  return () => {
    openChildModals.delete(token);
  };
};

/** True while a dialog that belongs to the Dashboard is open on top of it. */
export const isMonitorChildModalOpen = (): boolean => openChildModals.size > 0;

/** Keeps the registration in step with a dialog's `open` prop, and drops it when the dialog unmounts. */
export const useMonitorChildModal = (open: boolean): void => {
  useEffect(() => {
    if (!open) return undefined;

    return registerMonitorChildModal();
  }, [open]);
};

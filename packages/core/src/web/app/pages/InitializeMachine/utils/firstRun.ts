import storage from '@core/implementations/storage';

/** True until a machine has been set up or setup has been skipped once. */
export const isFirstRun = (): boolean => !storage.get('printer-is-ready');

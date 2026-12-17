import type { ServiceFailure } from '@core/app/constants/ipcEvents';
import { BackendEvents, MiscEvents } from '@core/app/constants/ipcEvents';
import { updateGhostStatus } from '@core/helpers/websocket';
import communicator from '@core/implementations/communicator';

interface BackendStatus {
  alive: boolean;
  failedToStart?: boolean;
  logFile?: string;
  port: number;
  reason?: ServiceFailure;
}

const applyStatus = (status: BackendStatus) => {
  window.FLUX.ghostPort = status.port;
  window.FLUX.logFile = status.logFile;
  window.FLUX.backendAlive = status.alive;
  window.FLUX.backendFailed = Boolean(status.failedToStart);
  updateGhostStatus(status.alive, status.reason);
};

const initBackendEvents = (): void => {
  communicator.on(BackendEvents.BackendUp, (_: unknown, status: BackendStatus) => applyStatus(status));
  communicator.on(BackendEvents.NotifyBackendStatus, (_: unknown, status: { backend: BackendStatus }) =>
    applyStatus(status.backend),
  );

  communicator.send(BackendEvents.CheckBackendStatus);
  communicator.send(MiscEvents.NotifyLanguage);
};

export default initBackendEvents;

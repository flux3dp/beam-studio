import { TabEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';

export const openMachines = (): void => communicator.send(TabEvents.OpenMachines);

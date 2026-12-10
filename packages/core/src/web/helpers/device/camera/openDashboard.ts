import type { IDeviceInfo } from '@core/interfaces/IDevice';

/**
 * The Machine menu's Dashboard action for a device. Imported on demand: menuDeviceActions pulls in the camera
 * dialogs, which import previewMode, so a static import from there would be a cycle.
 */
const openDashboard = async (device: IDeviceInfo): Promise<void> => {
  const { default: menuDeviceActions } = await import('@core/app/actions/beambox/menuDeviceActions');

  await menuDeviceActions.DASHBOARD(device);
};

export default openDashboard;

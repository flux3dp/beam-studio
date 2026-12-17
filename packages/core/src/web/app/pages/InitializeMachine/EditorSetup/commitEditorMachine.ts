import { sprintf } from 'sprintf-js';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { discoverManager } from '@core/helpers/api/discover';
import backgroundTasks from '@core/helpers/device/background';
import { setDefaultDelayTable } from '@core/helpers/device/defaultDelayTable';
import { isPreviewMachineBusy, notifyPreviewMachineChange } from '@core/helpers/device/previewSelection';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import {
  DEFAULT_WEB_BACKEND_PORT,
  restoreWebBackend,
  snapshotWebBackend,
  switchWebBackend,
} from '@core/helpers/webBackendEndpoint';
import storage from '@core/implementations/storage';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

/**
 * - done: the machine is this tab's machine now
 * - busy: the current machine is in use by the editor (camera preview, measuring); nothing was touched
 * - changed: the machine is not where the test found it, or it did not accept the connection
 * - cancelled: the user stopped waiting for the connection
 */
export type CommitStatus = 'busy' | 'cancelled' | 'changed' | 'done';

const MAX_POKE_IPS = 20;

/** Remember the address for discovery to ask, once, keeping the list bounded */
const rememberPokeIp = (ip: string): void => {
  if (!ip) return;

  const pokeIps: string[] = (storage.get('poke-ip-addr') ?? '').split(/[,;] ?/).filter(Boolean);

  if (pokeIps.includes(ip)) return;

  storage.set('poke-ip-addr', [...pokeIps, ip].slice(-MAX_POKE_IPS).join(','));
};

/** A foreground mode of the editor is using the current machine's connection */
const isMachineInUse = (): boolean => {
  const { isPreviewMode, isStarting } = useCameraPreviewStore.getState();
  const { mode } = useCanvasStore.getState();

  return (
    isPreviewMode ||
    isStarting ||
    mode === CanvasMode.CurveEngraving ||
    mode === CanvasMode.AutoFocus ||
    isPreviewMachineBusy()
  );
};

/**
 * "Use %s" over the editor: make the verified machine this tab's machine. The document is not touched (no
 * work area, size, annotation or first-run flag): only the selection, the remembered machine and address,
 * and on web this tab's backend address. The connection is made before anything is published, and on
 * failure the tab keeps the machine and address it had.
 */
export const commitEditorMachine = async (
  candidate: IDeviceInfo,
  { isDisposed = () => false }: { isDisposed?: () => boolean } = {},
): Promise<CommitStatus> => {
  if (isMachineInUse()) return 'busy';

  const web = isWeb();
  const inPreview = useCanvasStore.getState().mode === CanvasMode.PathPreview;
  const previousUuid = inPreview ? TopBarController.getSelectedDevice()?.uuid : undefined;
  let device = candidate;

  if (!web) {
    // the test passed a while ago: the machine must still be what discovery reports
    const latest = discoverManager.getLatestDeviceInfo(candidate.uuid);

    if (!latest) return 'changed';

    device = { ...candidate, ...latest };
  }

  // a background task on the machine asks first; one on another machine stops by itself
  if (!(await backgroundTasks.yieldTo(device))) return 'busy';

  const previousBackend = web ? snapshotWebBackend() : null;

  if (web) {
    // the machine serves the web app's API: this tab moves to it now, other open tabs keep theirs
    switchWebBackend({ host: device.ipaddr, port: DEFAULT_WEB_BACKEND_PORT });
    discoverManager.reconnect();
    discoverManager.poke(device.ipaddr);
  }

  const result = await deviceMaster.select(device, { cancellable: true });

  if (!result.success || isDisposed()) {
    if (previousBackend) {
      restoreWebBackend(previousBackend);
      discoverManager.reconnect();
    }

    return result.cancelled ? 'cancelled' : 'changed';
  }

  TopBarController.setSelectedDevice(device);
  storage.set('selected-device', device.uuid);
  rememberPokeIp(device.ipaddr);

  if (device.model === 'fhx2rf') await setDefaultDelayTable(device);

  if (inPreview && previousUuid !== device.uuid) notifyPreviewMachineChange();

  // the linking prompt, when it showed, already named the machine
  if (!result.linkPromptShown) {
    MessageCaller.openMessage({
      content: sprintf(i18n.lang.initialize.connect_machine_ip.connected_to, device.name),
      duration: 2,
      key: 'device-connected',
      level: MessageLevel.SUCCESS,
    });
  }

  return 'done';
};

export default commitEditorMachine;

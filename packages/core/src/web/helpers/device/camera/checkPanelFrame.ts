import DeviceConstants from '@core/app/constants/device-constants';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import type { CameraReport } from '@core/helpers/api/CameraFrameError';
import { discoverManager } from '@core/helpers/api/discover';
import backgroundTasks from '@core/helpers/device/background';
import deviceMaster from '@core/helpers/device-master';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import { canOfferPanelTest } from './canOfferPanelTest';

const MAX_BYTES = 16 * 1024 * 1024;
const TIMEOUT_MS = 10000;
let active = false;

const isIdle = (device: IDeviceInfo): boolean => {
  const current = deviceMaster.currentDevice;
  const latest = discoverManager.getLatestDeviceInfo(device.uuid);
  const preview = useCameraPreviewStore.getState();

  return Boolean(
    device.uuid &&
      device.serial &&
      current?.info.uuid === device.uuid &&
      current.info.serial === device.serial &&
      current.info.source === 'lan' &&
      current.info.model === device.model &&
      current.info.ipaddr === device.ipaddr &&
      current.control?.isConnected &&
      !current.control.hasPendingTasks &&
      current.control.getMode() === '' &&
      !current.camera &&
      latest?.alive &&
      latest.uuid === device.uuid &&
      latest.source === 'lan' &&
      latest.model === device.model &&
      latest.serial === device.serial &&
      latest.ipaddr === device.ipaddr &&
      !latest.password &&
      latest.lastAlive &&
      Date.now() - latest.lastAlive < 15000 &&
      latest.st_id === DeviceConstants.status.IDLE &&
      !preview.isStarting &&
      !preview.isPreviewMode &&
      !backgroundTasks.list().some((task) => task.busy),
  );
};

type Result = NonNullable<CameraReport['test']>;

/** BeamOSCamera.requireFrame: one request, no settings, camera selection, lights, motion or retry. */
export const checkPanelFrame = async (device: IDeviceInfo, signal: AbortSignal): Promise<Result> => {
  if (signal.aborted) return 'cancelled';

  if (active || !canOfferPanelTest(device) || !isIdle(device)) return 'inconclusive';

  active = true;

  try {
    return await new Promise<Result>((resolve) => {
      const socket = new WebSocket(`ws://${device.ipaddr}:8080/camera`);
      const chunks: ArrayBuffer[] = [];
      let expected = 0;
      let received = 0;
      let done = false;

      const finish = (result: Result) => {
        if (done) return;

        done = true;
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        socket.onmessage = socket.onopen = socket.onclose = socket.onerror = null;
        socket.close();
        chunks.length = 0;
        resolve(result);
      };
      const fail = () => finish('inconclusive');
      const cancel = () => finish('cancelled');
      const timer = setTimeout(fail, TIMEOUT_MS);

      signal.addEventListener('abort', cancel, { once: true });
      socket.binaryType = 'arraybuffer';
      socket.onerror = socket.onclose = fail;
      socket.onopen = () => {
        try {
          if (!isIdle(device)) return fail();

          socket.send(new Uint8Array([3, 0, 102]));
        } catch {
          fail();
        }
      };
      socket.onmessage = async ({ data }) => {
        if (!(data instanceof ArrayBuffer) || !data.byteLength) return fail();

        let chunk = data;

        if (!expected) {
          if (chunk.byteLength < 4) return fail();

          expected = new DataView(chunk).getUint32(0, true);

          if (expected < 4 || expected > MAX_BYTES) return fail();

          chunk = chunk.slice(4);
        }

        received += chunk.byteLength;

        if (received > expected || chunks.length >= 4096) return fail();

        chunks.push(chunk);

        if (received < expected) return;

        socket.onmessage = socket.onclose = socket.onerror = null;
        socket.close();

        try {
          const blob = new Blob(chunks, { type: 'image/jpeg' });
          const header = new Uint8Array(await blob.slice(0, 2).arrayBuffer());

          if (done || header[0] !== 255 || header[1] !== 216) return fail();

          const image = await createImageBitmap(blob);
          const valid = image.width > 0 && image.height > 0;

          image.close();
          finish(valid ? 'received' : 'inconclusive');
        } catch {
          fail();
        }
      };
    });
  } catch {
    return 'inconclusive';
  } finally {
    active = false;
  }
};

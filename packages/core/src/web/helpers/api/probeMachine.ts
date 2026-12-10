import isJson from '@core/helpers/is-json';
import { connectWebSocket } from '@core/helpers/sslIpHelper';
import { DEFAULT_WEB_BACKEND_PORT } from '@core/helpers/webBackendEndpoint';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

/**
 * Ask the machine at `ip` who it is, on a discover socket of its own (the QR launch's probe), without
 * making that address the tab's backend: the tab keeps talking to its current machine until the user
 * switches. Every machine the answering backend reports is passed to `onDevice`; the caller decides which
 * one it was looking for. Returns the function that ends the probe; nothing is reported after it.
 */
export const probeMachine = (
  ip: string,
  onDevice: (device: IDeviceInfo) => void,
  port: string = DEFAULT_WEB_BACKEND_PORT,
): (() => void) => {
  let isClosed = false;
  let socket: null | WebSocket = null;

  const connection = connectWebSocket({
    hostname: ip,
    method: 'discover',
    // nothing answered: the caller's countdown says so
    onFailed: () => {},
    onSettled: (winner) => {
      socket = winner as WebSocket;

      if (isClosed) {
        socket.close();

        return;
      }

      socket.onmessage = (event: MessageEvent) => {
        if (isClosed) return;

        const data =
          typeof event.data === 'string' && isJson(event.data)
            ? (JSON.parse(event.data) as Partial<IDeviceInfo>)
            : null;

        // a machine going away is reported too, as not alive
        if (data?.uuid && data?.ipaddr && data.alive !== false) onDevice(data as IDeviceInfo);
      };
      socket.send(JSON.stringify({ cmd: 'poke', ipaddr: ip }));
    },
    port,
  });

  return () => {
    if (isClosed) return;

    isClosed = true;
    connection.cancel();

    if (socket) {
      socket.onmessage = null;
      socket.close();
    }
  };
};

export default probeMachine;

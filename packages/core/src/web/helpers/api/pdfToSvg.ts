import arrayBuffer from '@core/helpers/arrayBuffer';
import Websocket from '@core/helpers/websocket';
import type { WrappedWebSocket } from '@core/interfaces/WebSocket';

interface ConversionReply {
  error?: string | string[];
  info?: string;
  message?: string;
  status?: string;
}

const failure = (reply?: ConversionReply) => {
  const error = Array.isArray(reply?.error) ? reply.error.join(' ') : reply?.error;

  return new Error(reply?.info || reply?.message || error || 'FLUXGhost: pdf2svg');
};

// The shared /ws/utils client replaces the previous command's listeners on every request.
// Keep conversion independent of font, contour and color operations, including after a timeout.
export const convertPdfToSvg = async (file: File): Promise<Blob> => {
  const data = await arrayBuffer(file);
  let socket: undefined | WrappedWebSocket;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await new Promise<Blob>((resolve, reject) => {
      const fail = (reply?: ConversionReply) => reject(failure(reply));

      socket = Websocket({
        autoReconnect: false,
        method: 'utils',
        onClose: () => fail(),
        onError: fail,
        onFatal: fail,
        onMessage: (reply: Blob | ConversionReply) => {
          if (reply instanceof Blob) {
            if (reply.size) resolve(reply);
            else fail();
          } else if (reply.status === 'continue') {
            socket?.send(data);
          } else {
            fail(reply);
          }
        },
      });

      timer = setTimeout(() => fail({ message: 'FLUXGhost: pdf2svg timeout' }), 120_000);
      socket.send(`pdf2svg ${data.byteLength}`);
    });
  } finally {
    clearTimeout(timer);
    socket?.close(false);
  }
};

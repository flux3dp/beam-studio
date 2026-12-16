import { EventEmitter } from 'eventemitter3';
import PQueue from 'p-queue';

import { sharpenInput } from '@core/helpers/image/sharpenInput';
import Websocket from '@core/helpers/websocket';
import type { WrappedWebSocket } from '@core/interfaces/WebSocket';

class OpenCVWebSocket extends EventEmitter {
  private ws: WrappedWebSocket;

  /**
   * Commands are two-phase (text command → continue → binary upload → ok):
   * sending a new command while a previous one is still uploading corrupts the
   * protocol, so commands run one at a time through the queue.
   */
  private commandQueue = new PQueue({ concurrency: 1 });

  constructor() {
    super();
    this.ws = Websocket({
      method: 'opencv',
      onError: (response) => {
        this.emit('error', response);
      },
      onFatal: (response) => {
        this.emit('fatal', response);
      },
      onMessage: (data) => {
        this.emit('message', data);
      },
      onOpen: () => {
        this.emit('open');
      },
    });
  }

  removeCommandListeners(): void {
    this.removeAllListeners('message');
    this.removeAllListeners('error');
    this.removeAllListeners('fatal');
  }

  setDefaultErrorResponse(reject: (reason?) => void, timeoutTimer?: NodeJS.Timeout): void {
    this.on('error', (response) => {
      if (timeoutTimer) {
        clearTimeout(timeoutTimer);
      }

      this.removeCommandListeners();
      reject(response);
    });
  }

  setDefaultFatalResponse(reject: (reason?) => void, timeoutTimer?: NodeJS.Timeout): void {
    this.on('fatal', (response) => {
      if (timeoutTimer) {
        clearTimeout(timeoutTimer);
      }

      this.removeCommandListeners();
      reject(response);
    });
  }

  private enqueue = <T>(task: () => Promise<T>): Promise<T> => this.commandQueue.add(task) as Promise<T>;

  /** Resolve once the websocket connection is open, so commands are never sent into the void */
  private waitForOpen = (timeoutMs = 10000): Promise<void> =>
    new Promise((resolve, reject) => {
      if (this.ws.currentState === WebSocket.OPEN) {
        resolve();

        return;
      }

      const onOpen = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.removeListener('open', onOpen);
        reject(new Error('Timeout waiting for opencv websocket to open'));
      }, timeoutMs);

      this.once('open', onOpen);
    });

  /** Only used by `sharpen`, from inside its queue slot: enqueueing this too would deadlock. */
  private async uploadUrl(url: string): Promise<{ [key: string]: string }> {
    const resp = await fetch(url);

    if (!resp.ok) throw new Error('Could not read sharpening input');

    const blob = await sharpenInput(await resp.blob());
    const data = await blob.arrayBuffer();
    const res = await this.upload(data, url);

    return res;
  }

  private upload(data: ArrayBuffer, url: string): Promise<{ [key: string]: string }> {
    return new Promise((resolve, reject) => {
      this.removeCommandListeners();
      this.setDefaultErrorResponse(reject);
      this.setDefaultFatalResponse(reject);
      this.on('message', (response: { [key: string]: string }) => {
        const { status } = response;

        if (['fail', 'none', 'ok'].includes(status)) {
          this.removeCommandListeners();
          resolve(response);
        } else if (status === 'continue') {
          this.ws.send(data);
        } else {
          console.log('strange message from /ws/opencv', response);
        }
      });
      this.ws.send(`upload ${url} ${data.byteLength}`);
    });
  }

  /**
   * A one-shot command that takes the image right after it: `<command> <byteLength> [<params>]`, then the bytes
   * on `continue`. Resolves with the `ok` reply.
   */
  private async uploadCommand<T>(command: string, imgBlob: Blob, params?: object): Promise<T> {
    const data = await imgBlob.arrayBuffer();

    return this.enqueue(async () => {
      await this.waitForOpen();

      return new Promise<T>((resolve, reject) => {
        this.removeCommandListeners();
        this.setDefaultErrorResponse(reject);
        this.setDefaultFatalResponse(reject);
        this.on('message', (response: T & { status: string }) => {
          const { status } = response;

          if (status === 'continue') {
            this.ws.send(data);
          } else if (status === 'ok') {
            this.removeCommandListeners();
            resolve(response);
            // 'Error' (capital) is fluxghost's undefined-command reply (BAD_PARAM_TYPE)
          } else if (['Error', 'fail', 'none'].includes(status)) {
            this.removeCommandListeners();
            reject(response);
          } else {
            console.log('strange message from /ws/opencv', response);
          }
        });
        this.ws.send([command, data.byteLength, ...(params ? [JSON.stringify(params)] : [])].join(' '));
      });
    });
  }

  async detectBlobs(
    imgBlob: Blob,
    params: { max_area?: number; min_area?: number; min_circularity?: number; min_convexity?: number } = {},
  ): Promise<{ points: Array<[number, number]> }> {
    const { points } = await this.uploadCommand<{ points?: Array<[number, number]> }>('detect_blobs', imgBlob, params);

    return { points: points ?? [] };
  }

  /**
   * Detect printed ArUco tags (DICT_4X4_50, dark on bright). Every tag found is returned, a repeated id
   * included; corners are in image pixel coordinates, clockwise from the tag's own top-left.
   * @param params.tag_size width of a tag in image px: sizes the detector's threshold windows, whose defaults
   * miss a tag seen up close
   */
  async detectTags(
    imgBlob: Blob,
    params: { tag_size?: number } = {},
  ): Promise<{ tags: Array<{ corners: Array<[number, number]>; id: number }> }> {
    const { tags } = await this.uploadCommand<{ tags?: Array<{ corners: Array<[number, number]>; id: number }> }>(
      'detect_tags',
      imgBlob,
      params,
    );

    return { tags: tags ?? [] };
  }

  /**
   * Detect the outer contours of the image content (alpha silhouette, or dark
   * area on light background). Returns contour point lists in image pixel
   * coordinates; offsetting the outline is done by the caller.
   */
  async imageContour(
    imgBlob: Blob,
    params: {
      epsilon?: number;
      min_area?: number;
      threshold?: number;
    } = {},
  ): Promise<{ contours: Array<Array<[number, number]>> }> {
    const { contours } = await this.uploadCommand<{ contours?: Array<Array<[number, number]>> }>(
      'image_contour',
      imgBlob,
      params,
    );

    return { contours: contours ?? [] };
  }

  async sharpen(imgUrl: string, sharpness: number, radius: number): Promise<Blob> {
    // shares the socket with the other commands, so it has to take its turn: `removeCommandListeners`
    // is global, and running alongside an in-flight command would strand that command's listeners
    return this.enqueue(async () => {
      await this.waitForOpen();

      return new Promise<Blob>((resolve, reject) => {
        this.removeCommandListeners();

        const setMessageHandler = () => {
          this.setDefaultErrorResponse(reject);
          this.setDefaultFatalResponse(reject);
          this.on('message', async (response) => {
            if (response.status === 'continue') {
              this.emit('message', response);
            } else if (response.status === 'need_upload') {
              try {
                await this.uploadUrl(imgUrl);
              } catch (error) {
                this.removeCommandListeners();
                reject(error);

                return;
              }
              setMessageHandler();
              this.ws.send(`sharpen ${imgUrl} ${sharpness} ${radius}`);
            }

            if (response instanceof Blob) {
              this.removeCommandListeners();
              resolve(response);
            }
          });
        };

        setMessageHandler();
        this.ws.send(`sharpen ${imgUrl} ${sharpness} ${radius}`);
      });
    });
  }
}

let singleton: null | OpenCVWebSocket = null;

/** Shared lazy singleton: the websocket is only connected on first use */
const getOpenCV = (): OpenCVWebSocket => {
  singleton = singleton || new OpenCVWebSocket();

  return singleton;
};

type ProbeableCommand = 'detectBlobs' | 'detectTags' | 'imageContour';

const supportChecks = new Map<ProbeableCommand, Promise<boolean>>();

/**
 * Whether the connected fluxghost supports the given opencv command (added in
 * 1.9.4): probes with a 1×1 image — an older backend answers `Error
 * BAD_PARAM_TYPE`. Success is cached per command; a failed probe is not, so a
 * transient backend outage does not stick for the session.
 */
export const checkOpenCvSupport = (command: ProbeableCommand): Promise<boolean> => {
  let check = supportChecks.get(command);

  if (!check) {
    check = (async () => {
      try {
        const canvas = document.createElement('canvas');

        canvas.width = 1;
        canvas.height = 1;

        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));

        if (!blob) throw new Error('Failed to create probe image');

        if (command === 'detectBlobs') await getOpenCV().detectBlobs(blob);
        else if (command === 'detectTags') await getOpenCV().detectTags(blob);
        else await getOpenCV().imageContour(blob, { min_area: 1 });

        return true;
      } catch (error) {
        console.warn(`opencv ${command} support check failed`, error);
        supportChecks.delete(command);

        return false;
      }
    })();
    supportChecks.set(command, check);
  }

  return check;
};

export default getOpenCV;

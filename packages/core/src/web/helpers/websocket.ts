import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import alertConstants from '@core/app/constants/alert-constants';
import type { ServiceFailure } from '@core/app/constants/ipcEvents';
import blobSegments from '@core/helpers/blob-segments';
import { withErrorReportConsent } from '@core/helpers/error-report/consent';
import type InsecureWebsocket from '@core/helpers/InsecureWebsocket';
import isJson from '@core/helpers/is-json';
import isWeb from '@core/helpers/is-web';
import Logger from '@core/helpers/logger';
import { serviceNotice } from '@core/helpers/serviceNotice';
import type { ConnectWebSocketResult } from '@core/helpers/sslIpHelper';
import { connectWebSocket } from '@core/helpers/sslIpHelper';
import { getWebBackendEndpoint } from '@core/helpers/webBackendEndpoint';
import storage from '@core/implementations/storage';
import type { Option, WebSocketPayload, WrappedWebSocket } from '@core/interfaces/WebSocket';

const WsLogger = Logger('websocket');
const logLimit = 100;
let wsErrorCount = 0;
let wsCreateFailedCount = 0;
let WS_ERROR_ALERT_THRESHOLD = 50;
let CREATE_FAILED_ALERT_THRESHOLD = 200;
/**
 * Retry interval used while the backend has not reported its port yet. A first launch on macOS can
 * sit in Gatekeeper's binary verification for minutes, so poll gently instead of hammering.
 */
const NO_PORT_RETRY_INTERVAL = 1500;
let hasAlerted = false;
let wasConnected = false;
let interrupted = false;
let ghostFailure: ServiceFailure | undefined;

const showGhostHint = (content: string) => {
  MessageCaller.openMessage({
    content,
    duration: 0,
    key: 'backend-error-hint',
    level: MessageLevel.ERROR,
    onClick: () => MessageCaller.closeMessage('backend-error-hint'),
  });
};

export const updateGhostStatus = (alive: boolean, reason?: ServiceFailure): void => {
  ghostFailure = reason;

  // Reserve the consent prompt for persistent failures.
  if (!alive && wasConnected && !interrupted && !hasAlerted) {
    interrupted = true;
    showGhostHint(serviceNotice('FLUXGhost', 'interrupted'));
  }
};

const onGhostConnected = () => {
  wsCreateFailedCount = 0;
  wsErrorCount = 0;
  wasConnected = true;
  ghostFailure = undefined;

  if (!interrupted && !hasAlerted) return;

  alertCaller.popById('backend-error');
  MessageCaller.closeMessage('backend-error-hint');

  if (interrupted) {
    MessageCaller.openMessage({
      content: serviceNotice('FLUXGhost', 'restored'),
      key: 'backend-error-hint',
      level: MessageLevel.SUCCESS,
    });
  }

  interrupted = false;
  hasAlerted = false;
};

const popBackendErrorAlert = () => {
  if (hasAlerted || isWeb()) return;

  hasAlerted = true;

  interrupted = wasConnected;

  const errorCode = '#802';
  const phase = interrupted ? 'interrupted' : 'startup';
  const message = serviceNotice('FLUXGhost', phase, ghostFailure ?? 'unknown');

  alertCaller.popById('backend-error');
  alertCaller.popUp(
    withErrorReportConsent(
      { id: 'backend-error', message: `${errorCode} ${message}`, type: alertConstants.SHOW_POPUP_ERROR },
      { device: null, errorCode },
    ),
  );
  showGhostHint(serviceNotice('FLUXGhost', phase));
};

export const setCurrentVersion = (version: string): void => {
  // Make sure this is called before beambox init write last-installed-version'
  if (!isWeb() && version !== storage.get('last-installed-version')) {
    WS_ERROR_ALERT_THRESHOLD *= 2;
    CREATE_FAILED_ALERT_THRESHOLD *= 2;
  }
};

// options:
//      hostname      - host name (Default: 127.0.0.1)
//      port          - what protocol uses (Default: 8000)
//      method        - method be called
//      autoReconnect - auto reconnect on close
//      onMessage     - fired on receive message
//      onError       - fired on a normal error happened
//      onFatal       - fired on a fatal error closed
//      onClose       - fired on connection closed
//      onOpen        - fired on connection connecting
export default (options: Option): WrappedWebSocket => {
  let pendingSends: WebSocketPayload[] = [];
  const defaultCallback = () => {};
  const defaultOptions = {
    autoReconnect: true,
    // this tab's backend: the remembered one, unless the tab keeps its own (see webBackendEndpoint)
    get hostname() {
      return getWebBackendEndpoint().host || '127.0.0.1';
    },
    method: '',
    onClose: defaultCallback,
    onError: defaultCallback,
    onFatal: defaultCallback,
    onMessage: defaultCallback,
    onOpen: defaultCallback,
    get port() {
      const { port } = getWebBackendEndpoint();

      if (port) {
        return port;
      }

      return isWeb() ? '8000' : window.FLUX.ghostPort;
    },
  };
  let ws: InsecureWebsocket | null | WebSocket = null;
  const trimMessage = (origMessage: string): string => {
    const message = origMessage.replace(/"/g, '');

    if (message.length > 200) {
      return `${message.substr(0, 200)}...`;
    }

    return message;
  };
  const organizeOptions = (opts: Option) => {
    const keys = Object.keys(defaultOptions) as Array<keyof Option>;
    const newOpts = { ...opts };

    for (let i = 0; i < keys.length; i += 1) {
      const name = keys[i];

      if (!['hostname', 'port'].includes(name) && typeof opts[name] === 'undefined') {
        newOpts[name] = defaultOptions[name] as any;
      }
    }

    return newOpts;
  };
  const socketOptions = organizeOptions(options);
  // A custom endpoint cannot establish the health of the managed local process.
  const usesLocalGhost = () => {
    if (isWeb() || socketOptions.hostname || socketOptions.port) return false;

    const { host, port } = getWebBackendEndpoint();

    return !host && !port;
  };
  const wsLog: { log: string[]; url: string } = {
    log: [],
    url: `/ws/${options.method}`,
  };
  const handleCreateWebSocketFailed = () => {
    if (usesLocalGhost()) {
      wsCreateFailedCount += 1;

      if (wsCreateFailedCount === CREATE_FAILED_ALERT_THRESHOLD) popBackendErrorAlert();
    }

    if (socketOptions.autoReconnect === true) {
      setTimeout(() => {
        createWebSocket(socketOptions);
      }, 300);
    }
  };

  const attachHandlers = (nodeWs: InsecureWebsocket | WebSocket, createWsOpts: Option) => {
    nodeWs.onerror = () => {
      if (!usesLocalGhost()) return;

      wsErrorCount += 1;

      // If ws error count exceed certain number Alert user there may be problems with backend
      if (wsErrorCount === WS_ERROR_ALERT_THRESHOLD) {
        popBackendErrorAlert();
      }
    };

    nodeWs.onmessage = (result: MessageEvent) => {
      if (isClosed) return;

      let data = isJson(result.data) ? JSON.parse(result.data) : result.data;
      let errorStr = '';
      let skipError = false;

      if (!(result.data instanceof Blob)) {
        const message = trimMessage(['<', result.data].join(' '));

        wsLog.log.push(message);
      } else {
        // Blob, not stringifiable
        const message = trimMessage(`< Blob, size: ${result.data.size}`);

        wsLog.log.push(message);
      }

      while (wsLog.log.length >= logLimit) {
        wsLog.log.shift();
      }

      if (typeof data === 'string') {
        data = data.replace(/\\/g, '\\\\');
        data = data.replace(/\bNaN\b/g, 'null');
        data = data.replace(/\r?\n|\r/g, ' ');
        data = isJson(data) === true ? JSON.parse(data) : data;
      }

      switch (data.status) {
        case 'error':
          errorStr = data instanceof Object ? data.error : '';
          skipError = false;

          if (data instanceof Object && Array.isArray(data.error)) {
            errorStr = data.error.join('_');
          }

          if (errorStr === 'NOT_EXIST_BAD_NODE') {
            skipError = true;
          }

          if (window.FLUX.allowTracking && !skipError) {
            // window.Raven.captureException(data);
            console.error('WS_ERROR', errorStr);
          }

          socketOptions.onError?.(data);
          break;
        case 'fatal':
          errorStr = data instanceof Object ? data.error : '';
          skipError = false;

          if (data instanceof Object && Array.isArray(data.error)) {
            errorStr = data.error.join('_');
          }

          if (errorStr === 'AUTH_ERROR') {
            skipError = true;
          }

          // if identify error, reconnect again
          if (errorStr === 'REMOTE_IDENTIFY_ERROR') {
            setTimeout(() => {
              createWebSocket(createWsOpts);
            }, 1000);

            return;
          }

          if (window.FLUX.allowTracking && !skipError) {
            // window.Raven.captureException(data);
            console.error('WS_FATAL', errorStr);
          }

          socketOptions.onFatal?.(data);
          break;
        // ignore below status
        case 'pong':
          break;
        default:
          socketOptions.onMessage?.(data);
          break;
      }
    };

    nodeWs.onclose = (result: CloseEvent) => {
      socketOptions.onClose?.(result);

      // The connection was closed abnormally without sending or receiving data
      // ref: http://tools.ietf.org/html/rfc6455#section-7.4.1
      if (result?.code === 1006) {
        wsLog.log.push('**abnormal disconnection**');
        socketOptions.onFatal?.(result);
      }

      if (socketOptions.autoReconnect === true) {
        createWebSocket(createWsOpts);
      } else {
        ws = null; // release
      }
    };
  };

  let isCreatingWebsocket = false;
  let isClosed = false;
  let pendingHandshake: ConnectWebSocketResult | undefined;

  const createWebSocket = (createWsOpts: Option): void => {
    // A retry may already have been scheduled when this wrapper was disposed.
    if (isClosed || isCreatingWebsocket) return;

    if (ws) {
      if (ws.readyState !== WebSocket.CLOSED) {
        ws.close();
      }

      ws = null;
    }

    const hostName = createWsOpts.hostname || defaultOptions.hostname;
    const port = createWsOpts.port || defaultOptions.port;

    if (port === undefined) {
      // No port yet is not a connection failure: the backend may still be starting, and on a first
      // launch that can take minutes. Only the main process can tell a slow start from a broken one
      // (missing binary, crash loop), so wait quietly and alert only on its verdict.
      if (window.FLUX.backendFailed && usesLocalGhost()) popBackendErrorAlert();

      if (socketOptions.autoReconnect === true) {
        setTimeout(() => createWebSocket(socketOptions), NO_PORT_RETRY_INTERVAL);
      }

      return;
    }

    isCreatingWebsocket = true;
    console.log(`Connecting to websocket ws://${hostName}:${port}/ws/${createWsOpts.method}`);

    const handshake = connectWebSocket({
      hostname: hostName,
      method: createWsOpts.method!,
      onFailed: () => {
        pendingHandshake = undefined;
        isCreatingWebsocket = false;

        if (isClosed) return;

        ws = null;
        handleCreateWebSocketFailed();
      },
      onSettled: (socket, openEvent) => {
        pendingHandshake = undefined;
        isCreatingWebsocket = false;

        // closed for good while the handshake was still running: nothing is sent on it
        if (isClosed) {
          socket.close();

          return;
        }

        ws = socket;

        if (usesLocalGhost() && port === defaultOptions.port) onGhostConnected();

        attachHandlers(socket, createWsOpts);
        socketOptions.onOpen?.(openEvent);

        pendingSends.forEach((msg) => sender(msg));
        pendingSends = [];
      },
      port: port!,
    });

    // Both socket constructors can fail synchronously, before connectWebSocket returns.
    if (isCreatingWebsocket) pendingHandshake = handshake;
  };

  let timer: NodeJS.Timeout;
  const keepAlive = () => {
    if (timer) {
      clearInterval(timer);
    }

    timer = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) {
        sender('ping');
      }
    }, 60 * 1000 /* ms */);
  };

  keepAlive();

  const sender = (data: WebSocketPayload) => {
    wsLog.log.push(trimMessage(['>', data, typeof data].join(' ')));

    if (data instanceof Blob === true) {
      blobSegments(data, (chunk) => {
        ws?.send(chunk);
      });
    } else {
      ws?.send(data);
    }

    keepAlive();
  };

  const initWebSocket = () => {
    console.log('Initializing websocket', socketOptions.method);
    createWebSocket(socketOptions);
  };

  initWebSocket();

  const wsobj = {
    close(reconnect?: boolean) {
      if (isClosed) return;

      if (typeof reconnect === 'boolean') {
        socketOptions.autoReconnect = reconnect;
      }

      if (reconnect === false) {
        isClosed = true;
        pendingHandshake?.cancel();
        pendingHandshake = undefined;
        pendingSends = [];
        clearInterval(timer);
      }

      if (ws !== null && ws.readyState !== WebSocket.CLOSED) {
        ws.close();
      }
    },
    get currentState() {
      return ws?.readyState ?? WebSocket.CLOSED;
    },
    log: wsLog.log,
    options: socketOptions,
    send(data: WebSocketPayload) {
      if (isClosed) return wsobj;

      if (!ws || ws.readyState !== WebSocket.OPEN) {
        pendingSends.push(data);
      } else {
        sender(data);
      }

      return wsobj;
    },
    setOnMessage(callback: (evt: MessageEvent) => void) {
      socketOptions.onMessage = callback;

      return wsobj;
    },
    url: `/ws/${options.method}`,
  };

  WsLogger.append(wsLog);

  return wsobj;
};

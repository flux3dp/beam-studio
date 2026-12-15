export type Option = Partial<{
  autoReconnect: boolean;
  hostname: string;
  method: string;
  onClose: (data: any) => void;
  onError: (error: any) => void;
  onFatal: (error: any) => void;
  onMessage: (data: any) => void;
  onOpen: (data: any) => void;
  port: string;
}>;

export type WebSocketPayload = ArrayBuffer | Blob | string;

export interface WrappedWebSocket {
  /**
   * `reconnect` replaces `autoReconnect`. `false` permanently closes the wrapper, cancels a pending
   * handshake, discards queued sends and stops the keep-alive ping.
   */
  close: (reconnect?: boolean) => void;
  currentState: number;
  log: string[];
  send: (data: WebSocketPayload) => WrappedWebSocket;
  setOnMessage: (onMessage: (data: any) => void) => WrappedWebSocket;
  url: string;
}

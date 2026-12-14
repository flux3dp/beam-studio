// Session-local diagnostics only. Never retain source files, device IDs or upload arguments.
interface EngineEvent {
  at: string;
  durationMs?: number;
  engine: 'fluxghost' | 'swiftray' | 'wasm';
  error?: string;
  stage: string;
  status: 'cancelled' | 'failed' | 'ok' | 'pending';
}

const history: EngineEvent[] = [];

export const recentOperations = (): EngineEvent[] => history.map((event) => ({ ...event }));

export const startOperation = (engine: EngineEvent['engine'], stage: string) => {
  const start = Date.now();
  const event: EngineEvent = { at: new Date(start).toISOString(), engine, stage, status: 'pending' };

  history.push(event);

  if (history.length > 30) history.shift();

  return (status: Exclude<EngineEvent['status'], 'pending'>, error?: unknown) => {
    if (event.status !== 'pending') return;

    event.status = status;
    event.durationMs = Math.max(0, Date.now() - start);

    const message = error instanceof Error ? error.name + ': ' + error.message : error;

    if (typeof message === 'string' && message) event.error = message.slice(0, 300);
  };
};

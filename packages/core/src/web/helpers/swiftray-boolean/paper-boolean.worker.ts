import type { Request } from './engine';
import { runPaperBoolean } from './paperEngine';

onmessage = ({ data }: MessageEvent<{ request: Request }>) => {
  try {
    postMessage({ d: runPaperBoolean(data.request) });
  } catch {
    postMessage({ error: true });
  }
};

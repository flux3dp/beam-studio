import { displayGrayscale, editBitmap } from './bitmap';
import { dashOutlines } from './dashes';
import { loadWorkerEngine, type Request } from './engine';
import { simplifyPath } from './path';
import { sharpen } from './sharpen';

onmessage = async ({ data }: MessageEvent<{ request: Request; url: string }>) => {
  try {
    const { request, url } = data;
    const engine = await loadWorkerEngine(url);

    if (request.type === 'path') {
      postMessage(simplifyPath(engine, request));
    } else if (request.type === 'dash') {
      postMessage(dashOutlines(engine, request.outlines));
    } else if (request.type === 'import' || request.type === 'canvas') {
      postMessage(await displayGrayscale(engine, request));
    } else if (request.type === 'sharpen') {
      postMessage(await sharpen(engine, request));
    } else {
      postMessage(await editBitmap(engine, request));
    }
  } catch {
    postMessage(null);
  }
};

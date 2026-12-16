import { loadBooleanEngine, type Request, runBoolean } from './engine';

async function read(url: string): Promise<ArrayBuffer> {
  if (url.startsWith('file:')) {
    const xhr = new XMLHttpRequest();

    xhr.open('GET', url, false);
    xhr.responseType = 'arraybuffer';
    xhr.send();

    return xhr.response;
  }

  const response = await fetch(url);

  if (!response.ok) throw new Error('Missing boolean module');

  return response.arrayBuffer();
}

let engine: ReturnType<typeof loadBooleanEngine> | undefined;

onmessage = async ({ data }: MessageEvent<{ request: Request; url: string }>) => {
  try {
    engine ??= read(data.url).then(loadBooleanEngine);

    const d = runBoolean(await engine, data.request);

    postMessage({ d });
  } catch {
    // Traps invalidate the reactor, including the C++ heap. Never reuse the instance.
    engine = undefined;
    postMessage({ error: true });
  }
};

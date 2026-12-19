import { analyze, type Request } from './engine';

async function read(url: string): Promise<ArrayBuffer> {
  if (url.startsWith('file:')) {
    // Electron's packaged file URLs require XHR.
    const xhr = new XMLHttpRequest();

    xhr.open('GET', url, false);
    xhr.responseType = 'arraybuffer';
    xhr.send();

    return xhr.response;
  }

  const response = await fetch(url);

  if (!response.ok) throw new Error('engine');

  return response.arrayBuffer();
}

onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    postMessage(await analyze(await read(data.url), data));
  } catch {
    postMessage('engine');
  }
};

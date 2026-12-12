import { parseSTL, sampleMesh } from './mesh';
import { compare, failure } from './slice';
import type { Request, Response } from './types';
import { MAX_BYTES, SliceError } from './types';

const send = (message: Response) => self.postMessage(message);

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const { file, settings } = data;

    if (file && (!/\.stl$/i.test(file.name) || !file.size || file.size > MAX_BYTES)) throw new SliceError('file');

    const mesh = file ? parseSTL(await file.arrayBuffer()) : sampleMesh();

    send(compare(mesh, settings, send));
  } catch (exception) {
    send(failure(exception));
  }
};

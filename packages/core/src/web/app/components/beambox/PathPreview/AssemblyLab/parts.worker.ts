import { buildParts } from './buildParts';
import type { Source } from './types';

self.onmessage = ({ data }: MessageEvent<{ canvasIds: string[]; sources: Source[] }>) => {
  try {
    const parts = buildParts(data.sources, data.canvasIds);
    const transfer = parts.flatMap((part) =>
      part.sheets.flatMap((sheet) => [
        sheet.positions.buffer,
        sheet.normals.buffer,
        ...(sheet.bent?.map(({ positions }) => positions.buffer) ?? []),
        ...(sheet.uv ? [sheet.uv.buffer] : []),
      ]),
    );

    self.postMessage(parts, { transfer });
  } catch (error) {
    console.warn('Assembly parts could not be built', error);
    self.postMessage(null);
  }
};

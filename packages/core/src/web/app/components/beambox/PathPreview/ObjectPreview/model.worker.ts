import { sampleStock } from './camera';
import { buildModel } from './geometry';
import { sampleRelief } from './relief';
import type { GeometryInput } from './types';

self.onmessage = ({ data: { artwork, camera, engraving, outlines } }: MessageEvent<GeometryInput>) => {
  try {
    const stock = camera && sampleStock(camera, artwork);
    const model = buildModel(artwork, outlines, stock?.points);
    const transfer = [model.normals.buffer, model.positions.buffer, model.uv.buffer];

    model.cameraColor = stock?.color;

    if (engraving) {
      try {
        Object.assign(model, sampleRelief(engraving));

        if (model.relief) transfer.push(model.relief.pixels.buffer);
      } catch (error) {
        console.warn('Engraving relief unavailable', error);
      }
    }

    self.postMessage(model, { transfer });
  } catch (error) {
    console.warn('Model geometry unavailable', error);
    self.postMessage(null);
  } finally {
    camera?.photo.close();
    engraving?.close();
  }
};

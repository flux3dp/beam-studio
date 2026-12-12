import { traceGlyph } from './traceGlyph';

self.onmessage = ({ data }: MessageEvent<ImageData>) => {
  try {
    self.postMessage({ d: traceGlyph(data) });
  } catch {
    self.postMessage({ error: 'text-outline' });
  }
};

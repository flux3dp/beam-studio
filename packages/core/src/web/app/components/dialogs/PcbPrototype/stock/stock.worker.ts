import { importStock } from './import';

self.onmessage = async ({ data }: MessageEvent<{ file: File; ring?: number }>) => {
  try {
    self.postMessage({ stock: await importStock(data.file, data.ring) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Cannot read the stock template.' });
  }
};

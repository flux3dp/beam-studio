export const createGlyphWorker = () =>
  new Worker(new URL(/* webpackChunkName: "svg-glyph.worker" */ './glyph.worker.ts', import.meta.url));

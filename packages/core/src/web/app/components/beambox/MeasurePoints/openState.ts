// Kept separate so native menu dispatch can guard editing commands without loading the UI.
let close: (() => void) | undefined;

export const isMeasuring = () => Boolean(close);

export function stopMeasurePoints() {
  const dispose = close;

  close = undefined;
  dispose?.();
}

export function registerMeasurePoints(dispose: () => void) {
  close = dispose;
}

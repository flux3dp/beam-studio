// Start DOM preparation in a new task *after* the browser has painted the loading
// surface. A hidden tab may stop receiving frames. Cancellation also releases
// callers immediately so the canvas lock never depends on visibility.
export function waitForPreviewPaint(signal: AbortSignal): Promise<void> {
  if (signal.aborted || document.hidden) return Promise.resolve();

  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    let timeout = setTimeout(finish, 100);
    const frame = requestAnimationFrame(() => {
      clearTimeout(timeout);
      timeout = setTimeout(finish, 0);
    });

    signal.addEventListener('abort', finish, { once: true });
  });
}

// A scene may consist of one very large layer. Check between DOM passes as
// well as within layers so a chain of microtasks cannot monopolize a frame.
export function preparationBudget(signal?: AbortSignal) {
  let start = performance.now();

  return async () => {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

    if (performance.now() - start < 6) return;

    await new Promise((resolve) => setTimeout(resolve, 0));

    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

    start = performance.now();
  };
}

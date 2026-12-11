/**
 * Outputs being prepared (Go, an exported task, a frame session, Path Preview, a Dashboard that
 * reruns a variable-text job) read the active canvas's layers, so the active canvas must not change
 * under them. Dependency-free so the output code can hold it without loading the editor.
 */
let locks = 0;

export const isCanvasSwitchLocked = (): boolean => locks > 0;

/** Keep the active canvas fixed until the returned release is called. Releasing twice does nothing. */
export const acquireCanvasLock = (): (() => void) => {
  let isReleased = false;

  locks += 1;

  return () => {
    if (isReleased) return;

    isReleased = true;
    locks -= 1;
  };
};

/** Keep the active canvas fixed while `task` runs */
export const withCanvasLocked = async <T>(task: () => Promise<T> | T): Promise<T> => {
  const release = acquireCanvasLock();

  try {
    return await task();
  } finally {
    release();
  }
};

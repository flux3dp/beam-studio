/**
 * Finder can send several open-file events before the first window exists. A BaseWindow
 * alone cannot receive them yet. Wait for Welcome, then deliver each request exactly once.
 */
export const createPendingFileOpens = (send: (filePath: string) => void) => {
  let ready = false;
  const pending: string[] = [];

  return {
    enqueue(filePath: null | string) {
      if (!filePath) return;

      if (ready) send(filePath);
      else pending.push(filePath);
    },
    onWelcomeReady() {
      ready = true;
      pending.splice(0).forEach((filePath) => send(filePath));
    },
    onWindowClosed() {
      ready = false;
    },
  };
};

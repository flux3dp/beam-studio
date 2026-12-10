/**
 * Tells every tab that job history changed. Only an invalidation crosses tabs, never a record or a job
 * file: each tab reads the committed state itself. Missed messages are caught up on window focus.
 */
const CHANNEL_NAME = 'beam-studio-job-history';

let channel: BroadcastChannel | null = null;
const listeners = new Set<() => void>();

const notifyLocal = (): void => {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.error('Job history listener failed', error);
    }
  });
};

const ensureChannel = (): void => {
  if (channel || typeof BroadcastChannel === 'undefined') return;

  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = notifyLocal;
};

/** Call after a committed write */
export const notifyJobHistoryChanged = (): void => {
  ensureChannel();

  try {
    channel?.postMessage({ type: 'changed' });
  } catch (error) {
    console.warn('Failed to broadcast a job history change', error);
  }

  notifyLocal();
};

export const subscribeJobHistoryChanged = (listener: () => void): (() => void) => {
  ensureChannel();
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

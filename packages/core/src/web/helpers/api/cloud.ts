import { axiosFluxId, fluxIDEvents, getCurrentUser } from '@core/helpers/api/flux-id';
import storage from '@core/implementations/storage';

const recordActivity = async (): Promise<void> => {
  const user = getCurrentUser();

  if (!user) {
    return;
  }

  const date = new Date().toISOString().slice(0, 10);

  if (storage.get('last-record-activity') === date) {
    return;
  }

  // This also runs as an event listener. A failed background request must remain retryable
  // without rejecting into the editor, whether the interceptor returns { error } or the request throws.
  try {
    const { data } = await axiosFluxId.post(
      '/user/activity/beam-studio',
      { version: window.FLUX.version },
      { withCredentials: true },
    );

    if (data?.status === 'ok') storage.set('last-record-activity', date);
  } catch {
    // Leave the date unchanged so a later update-user event can retry.
  }
};

fluxIDEvents.addListener('update-user', recordActivity);

export default { recordActivity };

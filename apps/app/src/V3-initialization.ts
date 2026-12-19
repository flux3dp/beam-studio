import { app, session } from '@electron/remote';

import storage from '@core/implementations/storage';

const initializedKey = 'beam-studio-v3-initialized';

function initializeV3(): void {
  if (!app.getVersion().startsWith('3.')) return;

  try {
    if (window.localStorage.getItem(initializedKey) === 'true') return;

    // The preference stores have not loaded yet. New profiles already default to 2.0.
    const preferences = storage.get('beambox-preference', false);

    if (preferences?.['font-convert'] === '1.0') {
      // Reserve space for the marker before changing the setting. Retry a failed save on next launch.
      window.localStorage.setItem(initializedKey, 'pending');
      storage.set('beambox-preference', { ...preferences, 'font-convert': '2.0' });
    }

    // Mark default profiles too, so choosing 1.0 later survives new tabs and quick restarts.
    window.localStorage.setItem(initializedKey, 'true');
    session.defaultSession.flushStorageData();
  } catch (error) {
    console.warn('Unable to complete Beam Studio v3 initialization', error);
  }
}

initializeV3();

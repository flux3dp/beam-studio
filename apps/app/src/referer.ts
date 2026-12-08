// Runs before main.ts (first module of the renderer entry in webpack.config.js): main.ts's imports already send
// requests (the web font catalog fetch starts when the Beambox page module loads), and a flux-id request that is in
// flight when this hook is registered never completes.
import { session } from '@electron/remote';

session.defaultSession.webRequest.onBeforeSendHeaders(
  {
    urls: [
      'https://id.flux3dp.com/*',
      'https://id-test.flux3dp.com/*',
      // YouTube refuses embeds without an https Referer (error 153); the file:// renderer sends none
      'https://www.youtube.com/*',
      'https://www.youtube-nocookie.com/*',
    ],
  },
  (details, callback) => {
    const referer = /https:\/\/id(-test)?.flux3dp.com/.exec(details.url);
    const header = details.requestHeaders;

    if (referer) header['Referer'] = referer[0];
    else if (details.url.includes('youtube')) header['Referer'] = 'https://flux3dp.com/';

    // Send new object to make sure header is updated
    callback({ requestHeaders: { ...header } });
  },
);

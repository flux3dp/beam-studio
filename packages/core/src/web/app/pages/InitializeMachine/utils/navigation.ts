import { hashMap } from '@core/helpers/hashHelper';

/**
 * "Back" from a connection guide. Goes to the previous setup screen by route instead of
 * `history.back()`, which leaves setup when the page was opened directly or reloaded.
 */
export const backToConnectionTypes = (model: string): void => {
  // Promark only connects over USB, so it never saw the connection type list
  if (!model || model === 'fpm1') {
    window.location.hash = hashMap.machineSetup;

    return;
  }

  window.location.hash = `#/initialize/connect/select-connection-type?${new URLSearchParams({ model })}`;
};

const guideRoutes = new Set(['ethernet', 'usb', 'wi-fi', 'wired']);

/** "Back" from the connection test: to the guide the user came through, named by the `via` parameter. */
export const backToGuide = (model: string, via: null | string): void => {
  // picked from the machines found on the network: there was no guide, only the machine picker
  if (via === 'found') {
    window.location.hash = hashMap.machineSetup;

    return;
  }

  if (!via || !guideRoutes.has(via)) {
    backToConnectionTypes(model);

    return;
  }

  window.location.hash = `#/initialize/connect/connect-${via}?${new URLSearchParams({ model })}`;
};

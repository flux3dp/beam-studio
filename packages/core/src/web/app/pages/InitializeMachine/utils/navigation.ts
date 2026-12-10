import { hashMap } from '@core/helpers/hashHelper';

import { navigateByHash } from '../flow/SetupFlowContext';

/**
 * "Back" from a connection guide. Goes to the previous setup screen by route instead of
 * `history.back()`, which leaves setup when the page was opened directly or reloaded.
 * `navigate` moves the editor overlay instead of the page when setup is shown over the editor.
 */
export const backToConnectionTypes = (model: string, navigate = navigateByHash): void => {
  // Promark only connects over USB, so it never saw the connection type list
  if (!model || model === 'fpm1') {
    navigate(hashMap.machineSetup);

    return;
  }

  navigate(`#/initialize/connect/select-connection-type?${new URLSearchParams({ model })}`);
};

const guideRoutes = new Set(['ethernet', 'usb', 'wi-fi', 'wired']);

/** "Back" from the connection test: to the guide the user came through, named by the `via` parameter. */
export const backToGuide = (model: string, via: null | string, navigate = navigateByHash): void => {
  // picked from the machines found on the network: there was no guide, only the machine picker
  if (via === 'found') {
    navigate(hashMap.machineSetup);

    return;
  }

  if (!via || !guideRoutes.has(via)) {
    backToConnectionTypes(model, navigate);

    return;
  }

  navigate(`#/initialize/connect/connect-${via}?${new URLSearchParams({ model })}`);
};

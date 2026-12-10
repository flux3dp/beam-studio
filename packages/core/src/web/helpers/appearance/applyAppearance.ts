import { MiscEvents } from '@core/app/constants/ipcEvents';
import { getRoleColor } from '@core/helpers/designTokens';
import { renderTokenStylesheet } from '@core/helpers/designTokens/renderStylesheet';
import communicator from '@core/implementations/communicator';

import type { AppearanceChoice, EffectiveAppearance } from './constants';
import type { AppearanceState } from './resolveAppearance';

export const TOKEN_STYLE_ID = 'bs-design-tokens';

/** What the desktop main process mirrors: null keeps its native theme as it is today */
export type NativeAppearance = null | { choice: AppearanceChoice; effective: EffectiveAppearance };

/**
 * Puts the effective appearance on <html>: the generated custom properties (once), data-appearance,
 * color-scheme for form controls and scrollbars, and the browser chrome colour. Body portals inherit all of it.
 */
export const applyAppearanceToDocument = (effective: EffectiveAppearance, doc: Document = document): void => {
  if (!doc.getElementById(TOKEN_STYLE_ID)) {
    const style = doc.createElement('style');

    style.id = TOKEN_STYLE_ID;
    style.textContent = renderTokenStylesheet();
    // first in <head>: the app's own rules win any tie
    doc.head.prepend(style);
  }

  const root = doc.documentElement;

  root.setAttribute('data-appearance', effective);
  root.style.colorScheme = effective;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', getRoleColor('chrome', effective));
};

export const toNativeAppearance = ({ choice, effective, isEnabled }: AppearanceState): NativeAppearance =>
  isEnabled ? { choice, effective } : null;

/** Tells the desktop main process (nativeTheme, window background); a no-op on web */
export const notifyNativeAppearance = (state: AppearanceState): void => {
  communicator.send(MiscEvents.SetAppearance, toNativeAppearance(state));
};

/** The Windows custom title bar colour, or null to leave today's colour in place */
export const getTitlebarColor = ({ effective, isEnabled }: AppearanceState): null | string =>
  isEnabled ? getRoleColor('chrome', effective) : null;

/**
 * Native side of the appearance (design-tokens-and-dark-mode PRD §8 "Lifecycle"): nativeTheme.themeSource,
 * which drives native menus, dialogs, the macOS title bar and every renderer's prefers-color-scheme, and
 * the background a window or tab view shows before its document paints.
 *
 * The renderers are the authority: they send their saved choice and palette (MiscEvents.SetAppearance)
 * only while the appearance development setting is on, and null otherwise. Until something is applied,
 * nothing here touches Electron, so the app keeps today's native behaviour.
 */
import type { BaseWindow } from 'electron';
import { ipcMain, nativeTheme } from 'electron';
import ElectronStore from 'electron-store';

import { MiscEvents } from '@core/app/constants/ipcEvents';
import type { NativeAppearance } from '@core/helpers/appearance/applyAppearance';
import { parseAppearanceChoice, resolveEffectiveAppearance } from '@core/helpers/appearance/resolveAppearance';
import { getRoleColor } from '@core/helpers/designTokens';

let current: NativeAppearance = null;

export const getNativeAppearance = (): NativeAppearance => current;

/** For a new window or tab view; undefined keeps Electron's default background, as today */
export const getNativeBackgroundColor = (): string | undefined =>
  current ? getRoleColor('surface-app', current.effective) : undefined;

/**
 * Before the first window: a choice saved through the Appearance row (only reachable with the development
 * setting on) sets the native theme and the loading background, so the first frame is not a flash of the
 * other palette. No saved choice, no change. The first renderer confirms or undoes it.
 */
export const initNativeAppearance = (storedChoice: unknown): void => {
  const choice = parseAppearanceChoice(storedChoice);

  if (!choice) return;

  nativeTheme.themeSource = choice;
  current = { choice, effective: resolveEffectiveAppearance(choice, nativeTheme.shouldUseDarkColors) };
};

export const initNativeAppearanceFromStore = (): void => initNativeAppearance(new ElectronStore().get('appearance'));

/** A renderer message as a native appearance; anything malformed counts as null */
export const toNativeAppearance = (value: unknown): NativeAppearance => {
  if (!value || typeof value !== 'object') return null;

  const { choice, effective } = value as Record<string, unknown>;
  const parsedChoice = parseAppearanceChoice(choice);

  if (!parsedChoice || (effective !== 'dark' && effective !== 'light')) return null;

  return { choice: parsedChoice, effective };
};

export const applyNativeAppearance = (next: NativeAppearance, window?: BaseWindow | null): void => {
  // nothing applied and nothing asked for: today's behaviour
  if (!next && !current) return;

  current = next;
  // 'system' is Electron's default
  nativeTheme.themeSource = next?.choice ?? 'system';

  const background = getNativeBackgroundColor();

  if (background && window && !window.isDestroyed()) window.setBackgroundColor(background);
};

/** Every tab reports the same saved state, so applying it again is harmless */
export const registerAppearanceEvents = (getWindow: () => BaseWindow | null): void => {
  ipcMain.on(MiscEvents.SetAppearance, (_event, next: unknown) =>
    applyNativeAppearance(toNativeAppearance(next), getWindow()),
  );
};

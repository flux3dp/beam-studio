import { create } from 'zustand';

import type { AppearanceState } from '@core/helpers/appearance/resolveAppearance';
import { resolveAppearance } from '@core/helpers/appearance/resolveAppearance';

/**
 * The appearance in use (design-tokens-and-dark-mode PRD). Written only by helpers/appearance/initAppearance,
 * from the saved choice, the development setting and the OS signal; read by the root theme, the Windows
 * title bar and Preferences. Until initAppearance runs it is today's light appearance.
 */
export const useAppearanceStore = create<AppearanceState>(() =>
  resolveAppearance({ isEnabled: false, stored: null, systemPrefersDark: undefined }),
);

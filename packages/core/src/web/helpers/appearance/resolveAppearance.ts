import { match } from 'ts-pattern';

import type { AppearanceChoice, EffectiveAppearance } from './constants';
import { APPEARANCE_CHOICES } from './constants';

/** A saved value as a choice; null when absent, unreadable or unknown */
export const parseAppearanceChoice = (value: unknown): AppearanceChoice | null =>
  APPEARANCE_CHOICES.includes(value as AppearanceChoice) ? (value as AppearanceChoice) : null;

/** The saved choice as the app reads it: an absent, unreadable or unknown value means System (PRD §7.4) */
export const readAppearanceChoice = (value: unknown): AppearanceChoice => parseAppearanceChoice(value) ?? 'system';

/** @param systemPrefersDark undefined when the system signal is unavailable, which resolves to Light */
export const resolveEffectiveAppearance = (
  choice: AppearanceChoice,
  systemPrefersDark: boolean | undefined,
): EffectiveAppearance =>
  match(choice)
    .with('light', () => 'light' as const)
    .with('dark', () => 'dark' as const)
    .with('system', () => (systemPrefersDark ? ('dark' as const) : ('light' as const)))
    .exhaustive();

export interface AppearanceState {
  /** the saved choice, kept even while the machinery is off */
  choice: AppearanceChoice;
  effective: EffectiveAppearance;
  /** the development setting is on */
  isEnabled: boolean;
  systemPrefersDark: boolean | undefined;
}

/** Off, the app keeps today's light appearance and retains the saved choice for later (PRD §10 step 4) */
export const resolveAppearance = ({
  isEnabled,
  stored,
  systemPrefersDark,
}: {
  isEnabled: boolean;
  stored: unknown;
  systemPrefersDark: boolean | undefined;
}): AppearanceState => {
  const choice = readAppearanceChoice(stored);

  return {
    choice,
    effective: isEnabled ? resolveEffectiveAppearance(choice, systemPrefersDark) : 'light',
    isEnabled,
    systemPrefersDark,
  };
};

/** A raw web storage value (JSON, or a bare string written by older code) */
export const parseStoredValue = (raw: null | string): unknown => {
  if (raw === null) return null;

  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
};

/** What the user chooses in Preferences → General (design-tokens-and-dark-mode PRD §8) */
export const APPEARANCE_CHOICES = ['system', 'light', 'dark'] as const;

export type AppearanceChoice = (typeof APPEARANCE_CHOICES)[number];

/** The palette in use; derived, never saved */
export type EffectiveAppearance = 'dark' | 'light';

/** Storage key of the saved choice (web localStorage JSON, desktop electron-store) */
export const APPEARANCE_STORAGE_KEY = 'appearance';

/**
 * The development setting that turns the appearance machinery on (PRD rollout step 3): localStorage
 * `appearance-dev` = `true`. Without it the app keeps today's light appearance whatever is saved, shows no
 * Appearance row and leaves the document and the native theme alone. Read once per page load.
 */
export const APPEARANCE_DEV_STORAGE_KEY = 'appearance-dev';

export const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)';

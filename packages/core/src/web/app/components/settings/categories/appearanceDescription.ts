import { match } from 'ts-pattern';

import type { AppearanceChoice } from '@core/helpers/appearance/constants';
import type { ILang } from '@core/interfaces/ILang';

/**
 * The line under the field (design-tokens-and-dark-mode PRD §7.1): the shade System gives right now, the
 * canvas note for an explicit choice, and, while a change from an explicit choice to System is not saved yet,
 * that it applies on Apply (the desktop window is still pinned to the old choice until then).
 */
export const getAppearanceDescription = ({
  saved,
  staged,
  systemPrefersDark,
  t,
}: {
  saved: AppearanceChoice;
  staged: AppearanceChoice;
  systemPrefersDark: boolean | undefined;
  t: ILang['appearance'];
}): string =>
  match(staged)
    .with('system', () => {
      if (saved !== 'system') return t.system_pending;

      return systemPrefersDark ? t.system_dark : t.system_light;
    })
    .with('light', 'dark', () => t.canvas_note)
    .exhaustive();

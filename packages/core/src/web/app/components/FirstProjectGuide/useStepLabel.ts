import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import useI18n from '@core/helpers/useI18n';

import { NUMBERED_STEPS, useFirstProjectGuideStore } from './store';
import type { GuideStep } from './types';

/** "Step 2 of 4 · Prepare", or the page's own title after the numbered steps */
const useStepLabel = (): string => {
  const { first_project_guide: t } = useI18n();
  const step = useFirstProjectGuideStore((state) => state.step);

  return match<GuideStep, string>(step)
    .with('safety', 'prepare', 'place', 'review', (numbered) => {
      const index = NUMBERED_STEPS.indexOf(numbered);

      return `${sprintf(t.step_count, { step: index + 1, total: NUMBERED_STEPS.length })} · ${t.steps[numbered]}`;
    })
    .with('inspect', () => t.after_run)
    .with('success', () => t.success_title)
    .exhaustive();
};

export default useStepLabel;

import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { NUMBERED_STEPS, useFirstProjectGuideStore } from './store';

/** "Step 3 of 7 · Focus on the material", or the success page's own title after the numbered pages */
const useStepLabel = (): string => {
  const { first_project_guide: t } = useI18n();
  const step = useFirstProjectGuideStore((state) => state.step);

  if (step === 'success') return t.success_title;

  const index = NUMBERED_STEPS.indexOf(step);

  return `${sprintf(t.step_count, { step: index + 1, total: NUMBERED_STEPS.length })} · ${t.steps[step]}`;
};

export default useStepLabel;

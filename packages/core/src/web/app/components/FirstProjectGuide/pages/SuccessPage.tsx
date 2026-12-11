import React from 'react';

import { Button, Spin } from 'antd';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import useI18n from '@core/helpers/useI18n';

import { useFirstProjectGuideStore } from '../store';

/** Physical edition, after I made this piece: the saved result, or the save error with Retry */
const SuccessPage = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const completion = useFirstProjectGuideStore((state) => state.completion);
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const retryCompletion = useFirstProjectGuideStore((state) => state.retryCompletion);

  return match(completion)
    .with('saving', () => <Spin size="small" />)
    .with('saved', () => <p role="status">{sprintf(t.marked_done, { machine: machine?.name ?? '' })}</p>)
    .with('failed', () => (
      <>
        <p role="alert">{t.save_failed}</p>
        <Button onClick={retryCompletion}>{t.retry}</Button>
      </>
    ))
    .with('idle', () => null)
    .exhaustive();
};

export default SuccessPage;

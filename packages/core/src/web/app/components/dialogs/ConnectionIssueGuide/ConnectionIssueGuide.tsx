import React, { useEffect, useMemo, useRef, useState } from 'react';

import { CloseOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import SetupPageLayout, {
  type SetupPageButtonConfig,
} from '@core/app/pages/InitializeMachine/Components/SetupPageLayout';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './ConnectionIssueGuide.module.scss';
import type { ConnectionIssueResult } from './context';
import { ConnectionIssueGuideContext } from './context';
import { getConnectionIssueSteps } from './steps';
import StepFail from './steps/StepFail';
import StepSuccess from './steps/StepSuccess';

interface ConnectionIssueGuideProps {
  model: WorkAreaModel;
  onClose: () => void;
}

const ConnectionIssueGuide = ({ model, onClose }: ConnectionIssueGuideProps): React.JSX.Element => {
  const {
    alert: tAlert,
    buttons: lang,
    connection_issue_guide: tGuide,
    print_and_cut: tPrintAndCut,
    topbar,
  } = useI18n();
  const [index, setIndex] = useState(0);
  const [primaryButton, setPrimaryButton] = useState<null | SetupPageButtonConfig>(null);
  const [result, setResult] = useState<ConnectionIssueResult | null>(null);
  const steps = useMemo(() => getConnectionIssueSteps(model), [model]);

  // The guide covers whatever page is beneath it. When that page changes (browser Back, a link), the
  // guide no longer belongs to what is on screen
  useEffect(() => {
    window.addEventListener('hashchange', onClose);

    return () => window.removeEventListener('hashchange', onClose);
  }, [onClose]);

  const headerRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);

  // Each step is a new view: keyboard and screen reader users start at the counter; a result page
  // has no counter and starts at its title
  useEffect(() => {
    if (!result) {
      counterRef.current?.focus({ preventScroll: true });

      return;
    }

    const heading = headerRef.current
      ?.closest('[role="dialog"]')
      ?.querySelector<HTMLElement>('[data-connection-issue-heading]');

    heading?.focus({ preventScroll: true });
  }, [index, result]);

  const isFirst = index === 0;
  const isLast = index === steps.length - 1;

  const goPrev = () => (isFirst ? onClose() : setIndex((prev) => prev - 1));
  const goNext = () => (isLast ? onClose() : setIndex((prev) => prev + 1));

  // Steps that override the primary button (e.g. StepVerify) reset it to null on unmount via context.
  const defaultPrimaryButton: SetupPageButtonConfig = {
    label: isLast ? lang.done : lang.next,
    onClick: goNext,
    primary: true,
  };

  let content: React.ReactNode;
  let buttons: SetupPageButtonConfig[];
  // Back sits at the bottom left, where the setup pages this guide opens over have it
  let onBack: (() => void) | undefined;

  if (result === 'success') {
    content = <StepSuccess />;
    buttons = [{ label: lang.done, onClick: onClose, primary: true }];
  } else if (result === 'fail') {
    content = <StepFail />;
    onBack = () => setResult(null);
    // The text sends the user to support: give them the way there
    buttons = [
      { label: topbar.menu.contact, onClick: () => browser.open(topbar.menu.link.contact_us) },
      { label: lang.done, onClick: onClose, primary: true },
    ];
  } else {
    content = steps[index].content;
    onBack = goPrev;
    buttons = [primaryButton ?? defaultPrimaryButton];
  }

  return (
    <ConnectionIssueGuideContext value={{ setPrimaryButton, setResult }}>
      <SetupPageLayout
        // on the first step the way back is leaving the guide
        backLabel={!result && isFirst ? tAlert.close : undefined}
        buttons={buttons}
        dialogLabel={tGuide.title}
        headerRow={
          <div className={styles.header} ref={headerRef}>
            {!result && (
              <span className={styles.counter} ref={counterRef} tabIndex={-1}>
                {sprintf(tPrintAndCut.step_progress, index + 1, steps.length)}
              </span>
            )}
            <Button
              aria-label={tAlert.close}
              className={styles.close}
              icon={<CloseOutlined />}
              onClick={onClose}
              type="text"
            />
          </div>
        }
        isDialog
        onBack={onBack}
        onClose={onClose}
      >
        {content}
      </SetupPageLayout>
    </ConnectionIssueGuideContext>
  );
};

export default ConnectionIssueGuide;

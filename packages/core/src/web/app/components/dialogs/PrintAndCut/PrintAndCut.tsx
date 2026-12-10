import React, { useEffect, useMemo, useRef } from 'react';

import { Button } from 'antd';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import BackButton from '@core/app/widgets/FullWindowPanel/BackButton';
import FullWindowPanel from '@core/app/widgets/FullWindowPanel/FullWindowPanel';
import Header from '@core/app/widgets/FullWindowPanel/Header';
import Sider from '@core/app/widgets/FullWindowPanel/Sider';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import useI18n from '@core/helpers/useI18n';

import Canvas from './Canvas';
import { printAndCutSteps } from './constants';
import styles from './index.module.scss';
import StepAlign from './steps/StepAlign';
import StepExport from './steps/StepExport';
import StepPaper from './steps/StepPaper';
import StepResume from './steps/StepResume';
import StepSetup from './steps/StepSetup';
import { isContourCurrent, usePrintAndCutStore } from './store';
import { generateAlignedCutLayer } from './utils/generateCutLayer';

interface Props {
  onClose: () => void;
}

const PrintAndCut = ({ onClose }: Props): React.JSX.Element => {
  useNewShortcutsScope();

  const { buttons: tButtons, print_and_cut: t } = useI18n();
  const isProcessing = usePrintAndCutStore((state) => state.isProcessing);
  // outline mode has nothing to cut until a path is traced for the current offset
  const isMissingContour = usePrintAndCutStore((state) => state.step === 'setup' && !isContourCurrent(state));
  const isResume = usePrintAndCutStore((state) => state.isResume);
  const nextStep = usePrintAndCutStore((state) => state.nextStep);
  const pdfExported = usePrintAndCutStore((state) => state.pdfExported);
  const prevStep = usePrintAndCutStore((state) => state.prevStep);
  const reset = usePrintAndCutStore((state) => state.reset);
  const setStep = usePrintAndCutStore((state) => state.setStep);
  const step = usePrintAndCutStore((state) => state.step);

  useEffect(() => reset, [reset]);

  // moving between steps puts focus on the new step's heading, so the step
  // change is announced and reading starts there; not on opening the dialog
  const stepHeadingRef = useRef<HTMLDivElement>(null);
  const shownStepRef = useRef(step);

  useEffect(() => {
    if (shownStepRef.current === step) return;

    shownStepRef.current = step;
    stepHeadingRef.current?.focus();
  }, [step]);

  const handleFinish = () => {
    generateAlignedCutLayer();
    onClose();
  };

  const stepIndex = printAndCutSteps.indexOf(step);
  const stepTitles = [t.step_setup, t.step_paper, t.step_export, t.step_align];
  // 'resume' is a virtual entry step; its own buttons live in StepResume
  const isResumeStep = useMemo(() => step === 'resume', [step]);

  // the step heading, the step's controls and the footer: the desktop sider and
  // the mobile sheet both show them, around the same canvas
  const stepHeading = (
    <div className={styles.step}>
      {!isResume && (
        <div className={styles.progress}>{sprintf(t.step_progress, stepIndex + 1, printAndCutSteps.length)}</div>
      )}
      <div aria-level={2} className={styles.title} ref={stepHeadingRef} role="heading" tabIndex={-1}>
        {isResumeStep ? t.resume_title : stepTitles[stepIndex]}
      </div>
    </div>
  );
  const stepBody = match(step)
    .with('resume', () => <StepResume />)
    .with('setup', () => <StepSetup />)
    .with('paper', () => <StepPaper />)
    .with('export', () => <StepExport />)
    .with('align', () => <StepAlign />)
    .exhaustive();
  const footer = !isResumeStep && (
    <div className={styles.footer}>
      {stepIndex > 0 && (
        // in resume mode the only linear step reached is align; its back
        // returns to the resume screen instead of the skipped export step
        <Button disabled={isProcessing} onClick={isResume ? () => setStep('resume') : prevStep}>
          {tButtons.back}
        </Button>
      )}
      {step === 'align' ? (
        // navigation is blocked while the capture + align flow runs
        <Button disabled={isProcessing} onClick={handleFinish} type="primary">
          {t.finish}
        </Button>
      ) : (
        // on export, Next stays default until the PDF is exported, leaving
        // Export PDF the sole primary action; it never blocks on it
        <Button
          disabled={isMissingContour || isProcessing}
          onClick={nextStep}
          type={step === 'export' && !pdfExported ? 'default' : 'primary'}
        >
          {tButtons.next}
        </Button>
      )}
    </div>
  );

  return (
    <FullWindowPanel
      mobileTitle={t.title}
      onClose={onClose}
      renderContents={() => (
        <>
          <Sider className={styles.sider}>
            <BackButton onClose={onClose}>{tButtons.back_to_beam_studio}</BackButton>
            <Header title={t.title} />
            {stepHeading}
            {stepBody}
            {footer}
          </Sider>
          <Canvas />
        </>
      )}
      renderMobileContents={() => (
        <>
          {stepHeading}
          {stepBody}
          {footer}
        </>
      )}
      renderMobileFixedContent={() => <Canvas />}
    />
  );
};

export default PrintAndCut;

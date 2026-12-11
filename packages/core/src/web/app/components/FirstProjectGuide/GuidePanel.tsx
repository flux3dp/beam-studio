import React, { useEffect, useRef } from 'react';

import { CloseOutlined, MinusOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { showFlux101 } from '@core/app/components/dialogs/Flux101';
import useI18n from '@core/helpers/useI18n';

import styles from './FirstProjectGuide.module.scss';
import { READING_EXAMPLE_MODEL } from './manifest';
import { ACKNOWLEDGMENT_ID } from './pages/ProjectPage';
import StepBody from './StepBody';
import { useFirstProjectGuideStore } from './store';
import useStepLabel from './useStepLabel';
import { focusEditorControl, GO_BUTTON_ID } from './utils/focusControl';
import { modelLabelOf } from './utils/machine';

interface GuidePanelProps {
  /** the step heading, for a host that has to focus it itself (the sheet, once it has opened) */
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
  titleId: string;
  /** rail: the nonmodal editor panel, which can collapse; sheet: the phone's reading sheet */
  variant: 'rail' | 'sheet';
}

/**
 * The guide's page: title with Collapse and End guide (Close when reading), the machine it is
 * about, the step heading, notices, the step's text and its Back / forward buttons. Every way
 * forward is a user's choice; the guide itself never presses an editor control.
 */
const GuidePanel = ({ headingRef, titleId, variant }: GuidePanelProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const {
    back,
    close,
    completion,
    confirmMade,
    confirmPlacement,
    isAcknowledged,
    isPaused,
    machine,
    machineLabel,
    mode,
    next,
    notice,
    notStarted,
    onBackToChecklist,
    reportFinished,
    setCollapsed,
    starter,
    startRun,
    step,
  } = useFirstProjectGuideStore();
  const ownHeadingRef = useRef<HTMLHeadingElement>(null);
  const stepHeadingRef = headingRef ?? ownHeadingRef;
  // set when a button hands focus to an editor control, so the new step does not take it back
  const keepFocusRef = useRef(false);
  const stepLabel = useStepLabel();
  const isPhysical = mode === 'physical';

  // on open, on expand and on every step: the step heading, which also reads the count out
  useEffect(() => {
    if (keepFocusRef.current) {
      keepFocusRef.current = false;

      return;
    }

    stepHeadingRef.current?.focus({ preventScroll: true });
  }, [step, stepHeadingRef]);

  const exampleMachine = sprintf(t.example_machine, { model: modelLabelOf(READING_EXAMPLE_MODEL) });
  // the checklist's own line for the machine when it gave one; an unknown model keeps its name only
  const identity = machine
    ? machineLabel || [machine.name, modelLabelOf(machine.model)].filter(Boolean).join(' · ')
    : exampleMachine;

  const backToChecklist = () => {
    close();
    onBackToChecklist?.();
  };
  const finishButton = (
    <Button onClick={backToChecklist} type="primary">
      {onBackToChecklist ? t.back_to_checklist : t.close}
    </Button>
  );
  const backButton = <Button onClick={back}>{t.back}</Button>;
  const nextButton = (isDisabled = false, describedBy?: string) => (
    <Button aria-describedby={describedBy} disabled={isDisabled} onClick={next} type="primary">
      {t.next}
    </Button>
  );

  const footer = match(step)
    .with('project', () =>
      isPhysical ? nextButton(!isAcknowledged, isAcknowledged ? undefined : ACKNOWLEDGMENT_ID) : nextButton(),
    )
    .with('example', () => (
      <>
        {backButton}
        {nextButton(isPhysical && (starter !== 'loaded' || isPaused))}
      </>
    ))
    .with('focus', () => (
      <>
        {backButton}
        {nextButton(isPhysical && isPaused)}
      </>
    ))
    .with('place', () => (
      <>
        {backButton}
        {isPhysical ? (
          <Button disabled={isPaused} onClick={confirmPlacement} type="primary">
            {t.placement_checked}
          </Button>
        ) : (
          nextButton()
        )}
      </>
    ))
    .with('review', () => (
      <>
        {backButton}
        {isPhysical ? (
          <Button
            disabled={isPaused}
            onClick={() => {
              if (!startRun()) return;

              keepFocusRef.current = true;
              focusEditorControl(GO_BUTTON_ID);
            }}
            type="primary"
          >
            {sprintf(t.show_go, { go: lang.tutorial.newInterface.start_work })}
          </Button>
        ) : (
          nextButton()
        )}
      </>
    ))
    .with('attend', () =>
      isPhysical ? (
        <>
          <Button onClick={notStarted}>{t.unstarted}</Button>
          <Button disabled={isPaused} onClick={reportFinished} type="primary">
            {t.reported_finished}
          </Button>
        </>
      ) : (
        <>
          {backButton}
          {nextButton()}
        </>
      ),
    )
    .with('inspect', () =>
      isPhysical ? (
        <Button disabled={isPaused || completion === 'saving'} onClick={confirmMade} type="primary">
          {t.made_it}
        </Button>
      ) : (
        <>
          {backButton}
          {finishButton}
        </>
      ),
    )
    .with('success', () => (
      <>
        {onBackToChecklist && <Button onClick={backToChecklist}>{t.back_to_checklist}</Button>}
        <Button
          onClick={() => {
            close();
            showFlux101();
          }}
          type="primary"
        >
          {t.open_flux_101}
        </Button>
      </>
    ))
    .exhaustive();

  return (
    <div className={styles.panel}>
      <div className={styles.header}>
        <h2 className={styles.title} id={titleId}>
          {isPhysical ? t.make_example : t.title_read}
        </h2>
        {variant === 'rail' && (
          <Button
            aria-label={t.collapse}
            className={styles['icon-button']}
            icon={<MinusOutlined />}
            onClick={() => setCollapsed(true)}
            title={t.collapse}
            type="text"
          />
        )}
        {variant === 'rail' ? (
          <Button className={styles.end} onClick={close} type="text">
            {isPhysical ? t.end_guide : t.close}
          </Button>
        ) : (
          <Button
            aria-label={t.close}
            className={styles['icon-button']}
            icon={<CloseOutlined />}
            onClick={close}
            type="text"
          />
        )}
      </div>
      <p className={styles.identity}>{identity}</p>
      {/* a machine the app does not know reads the beamo II example, labeled as such */}
      {machine && !modelLabelOf(machine.model) && <p className={styles.identity}>{exampleMachine}</p>}
      <h3 className={styles.step} ref={stepHeadingRef} tabIndex={-1}>
        {stepLabel}
      </h3>
      <div aria-live="polite" className={styles.notices}>
        {isPhysical && isPaused && machine && (
          <p className={styles.notice}>
            {sprintf(t.reconnect, { machine: machine.name })} {t.paused}
          </p>
        )}
        {notice === 'changed' && <p className={styles.notice}>{t.changed}</p>}
      </div>
      <div className={styles.body}>
        <StepBody />
      </div>
      <div className={styles.footer}>{footer}</div>
    </div>
  );
};

export default GuidePanel;

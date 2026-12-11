import React, { useEffect, useRef } from 'react';

import { CloseOutlined, MinusOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { showFlux101 } from '@core/app/components/dialogs/Flux101';
import useI18n from '@core/helpers/useI18n';

import styles from './FirstProjectGuide.module.scss';
import { PHOTO_NEEDED_ID } from './ids';
import { READING_EXAMPLE_MODEL } from './manifest';
import StepBody from './StepBody';
import { useFirstProjectGuideStore } from './store';
import useFreshPhoto from './useFreshPhoto';
import useStepLabel from './useStepLabel';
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
    confirmFocus,
    confirmMade,
    confirmPlacement,
    isPaused,
    machine,
    markDifferent,
    mode,
    next,
    notice,
    onBackToChecklist,
    report,
    setCollapsed,
    starter,
    startRun,
    step,
  } = useFirstProjectGuideStore();
  const ownHeadingRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const stepHeadingRef = headingRef ?? ownHeadingRef;
  const stepLabel = useStepLabel();
  const hasPhoto = useFreshPhoto();
  const isPhysical = mode === 'physical';

  // on open, on expand and on every step: the step heading, which also reads the count out; never
  // taken from the editor (using Go moves the guide on while the user works with the top bar)
  useEffect(() => {
    const active = document.activeElement;

    if (active && active !== document.body && !panelRef.current?.contains(active)) return;

    stepHeadingRef.current?.focus({ preventScroll: true });
  }, [step, stepHeadingRef]);

  // the machine's name once; reading without a machine (or for one the app does not know) names the example
  const exampleMachine = sprintf(t.example_machine, { model: modelLabelOf(READING_EXAMPLE_MODEL) });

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
    .with('project', () => nextButton())
    .with('example', () => (
      <>
        {backButton}
        {nextButton(isPhysical && (starter !== 'loaded' || isPaused))}
      </>
    ))
    .with('focus', () => (
      <>
        {backButton}
        {/* one statement, one press: the wood is focused, on to placing the picture */}
        {isPhysical ? (
          <Button disabled={isPaused} onClick={confirmFocus} type="primary">
            {t.focus_checked}
          </Button>
        ) : (
          nextButton()
        )}
      </>
    ))
    .with('place', () => (
      <>
        {backButton}
        {isPhysical ? (
          <Button
            aria-describedby={hasPhoto ? undefined : PHOTO_NEEDED_ID}
            disabled={isPaused || !hasPhoto}
            onClick={confirmPlacement}
            type="primary"
          >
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
          <Button disabled={isPaused} onClick={startRun} type="primary">
            {t.next}
          </Button>
        ) : (
          nextButton()
        )}
      </>
    ))
    .with('attend', () => (
      <>
        {backButton}
        {isPhysical ? (
          <Button disabled={isPaused} onClick={() => report('finished')} type="primary">
            {t.reported_finished}
          </Button>
        ) : (
          nextButton()
        )}
      </>
    ))
    .with('inspect', () =>
      isPhysical ? (
        <>
          <Button onClick={markDifferent}>{t.different}</Button>
          <Button disabled={isPaused || completion === 'saving'} onClick={confirmMade} type="primary">
            {t.made_it}
          </Button>
        </>
      ) : (
        <>
          {backButton}
          {finishButton}
        </>
      ),
    )
    // the course is the optional next step; the checklist is the way back
    .with('success', () => (
      <>
        <Button
          onClick={() => {
            close();
            showFlux101();
          }}
        >
          {t.open_flux_101}
        </Button>
        {onBackToChecklist && (
          <Button onClick={backToChecklist} type="primary">
            {t.back_to_checklist}
          </Button>
        )}
      </>
    ))
    .exhaustive();

  return (
    <div className={styles.panel} ref={panelRef}>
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
      <p className={styles.identity}>{machine ? machine.name : exampleMachine}</p>
      {/* a machine the app does not know reads the beamo II example, labeled as such */}
      {machine && !modelLabelOf(machine.model) && <p className={styles.identity}>{exampleMachine}</p>}
      {/* the celebration shows its title large under the picture; the heading stays for focus and screen readers */}
      <h3
        className={classNames(styles.step, { [styles['visually-hidden']]: step === 'success' })}
        ref={stepHeadingRef}
        tabIndex={-1}
      >
        {stepLabel}
      </h3>
      <div aria-live="polite" className={styles.notices}>
        {isPhysical && isPaused && machine && (
          <p className={styles.notice}>
            {sprintf(t.reconnect, { machine: machine.name })} {t.paused}
          </p>
        )}
        {match(notice)
          .with('changed', () => <p className={styles.notice}>{t.changed}</p>)
          .with('photo', () => <p className={styles.notice}>{t.photo_needed}</p>)
          .with(null, () => null)
          .exhaustive()}
      </div>
      <div className={styles.body}>
        <StepBody />
      </div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </div>
  );
};

export default GuidePanel;

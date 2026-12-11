import React, { useState } from 'react';

import { Button, Checkbox, Spin } from 'antd';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import styles from './FirstProjectGuide.module.scss';
import HelpLinks from './HelpLinks';
import { READING_EXAMPLE_MODEL } from './manifest';
import { useFirstProjectGuideStore } from './store';
import { focusEditorControl, PREVIEW_BUTTON_ID } from './utils/focusControl';
import { isKnownModel } from './utils/machine';
import { getApprovedPack, getPackCopy, getPilotModels } from './utils/packs';

/** id of the safety checkbox's text; the physical edition's Next names it as the reason it is unavailable */
export const ACKNOWLEDGMENT_ID = 'first-project-guide-acknowledgment';

/**
 * Reading a machine whose model can make the example: why this is the reading edition and how to
 * get the physical one (a phone never makes it; elsewhere the machine has to be selected and live)
 */
const MakeHint = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const isMobile = useIsMobile();
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const mode = useFirstProjectGuideStore((state) => state.mode);

  if (mode !== 'reading' || !machine || !getApprovedPack(machine.model)) return null;

  return (
    <p className={styles.hint}>{isMobile ? t.phone_reading : sprintf(t.live_required, { machine: machine.name })}</p>
  );
};

const SafetyBody = (): React.ReactNode => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const pack = useFirstProjectGuideStore((state) => state.pack);
  const isAcknowledged = useFirstProjectGuideStore((state) => state.isAcknowledged);
  const setAcknowledged = useFirstProjectGuideStore((state) => state.setAcknowledged);
  const copy = pack && getPackCopy(pack);
  const pilotModels = getPilotModels();
  const model = isKnownModel(machine?.model) ? machine.model : READING_EXAMPLE_MODEL;

  return (
    <>
      <MakeHint />
      {copy ? (
        <>
          <p className={styles.project}>{copy.name}</p>
          <p>{copy.description}</p>
          <p>{sprintf(t.material, { material: copy.material })}</p>
        </>
      ) : (
        <>
          <p>{t.reading_intro}</p>
          {machine && pilotModels.length > 0 && !pilotModels.includes(machine.model) && (
            <p>
              {sprintf(t.available_for, {
                models: pilotModels.map((pilotModel) => getWorkarea(pilotModel).label).join(', '),
              })}
            </p>
          )}
        </>
      )}
      {/* the pack's reviewed sentences, then the ones the app already ships; no new safety advice here */}
      <ul className={styles.safety}>
        {copy?.safety.map((sentence) => <li key={sentence}>{sentence}</li>)}
        <li>{lang.tips.machine_no_unattended_operation}</li>
      </ul>
      <HelpLinks lessonIds={['1-2', '1-3']} model={model} />
      {copy && (
        <Checkbox checked={isAcknowledged} onChange={(event) => setAcknowledged(event.target.checked)}>
          <span id={ACKNOWLEDGMENT_ID}>{copy.acknowledgment}</span>
        </Checkbox>
      )}
    </>
  );
};

const StarterBlock = (): React.ReactNode => {
  const { first_project_guide: t, topbar } = useI18n();
  const pack = useFirstProjectGuideStore((state) => state.pack)!;
  const starter = useFirstProjectGuideStore((state) => state.starter);
  const isPaused = useFirstProjectGuideStore((state) => state.isPaused);
  const openStarter = useFirstProjectGuideStore((state) => state.openStarter);
  const cancelStarter = useFirstProjectGuideStore((state) => state.cancelStarter);
  const openButton = (
    <Button disabled={isPaused} onClick={openStarter}>
      {t.open_starter}
    </Button>
  );

  return (
    <div className={styles.starter}>
      {match(starter)
        .with('idle', () => openButton)
        .with('loading', () => (
          <>
            <span className={styles.busy} role="status">
              <Spin size="small" /> {t.loading_starter}
            </span>
            <Button onClick={cancelStarter}>{t.cancel}</Button>
          </>
        ))
        .with('loaded', () => <p role="status">{`${getPackCopy(pack).name} · ${t.one_engraving_layer}`}</p>)
        .with('failed', () => (
          <>
            <p role="alert">{t.load_failed}</p>
            <Button disabled={isPaused} onClick={openStarter}>
              {t.retry}
            </Button>
          </>
        ))
        .with('needs-new-project', () => (
          <>
            <p role="alert">
              <strong>{t.new_project_title}</strong>
            </p>
            <p>{sprintf(t.new_project_desc, { file: topbar.menu.file, new: topbar.menu.clear_scene })}</p>
            {openButton}
          </>
        ))
        .exhaustive()}
    </div>
  );
};

const PrepareBody = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const pack = useFirstProjectGuideStore((state) => state.pack);
  const [isFocusShown, setIsFocusShown] = useState(false);
  const model = isKnownModel(machine?.model) ? machine.model : READING_EXAMPLE_MODEL;
  const copy = pack && getPackCopy(pack);

  return (
    <>
      <p>{sprintf(t.prepare_text, { model: getWorkarea(model).label })}</p>
      {copy && (
        <>
          <Button
            aria-controls="first-project-guide-focus"
            aria-expanded={isFocusShown}
            className={styles.link}
            onClick={() => setIsFocusShown(!isFocusShown)}
            type="link"
          >
            {t.focus_instructions}
          </Button>
          {isFocusShown && (
            <ol className={styles['focus-steps']} id="first-project-guide-focus">
              {copy.focusSteps.map((focusStep) => (
                <li key={focusStep}>{focusStep}</li>
              ))}
            </ol>
          )}
        </>
      )}
      <HelpLinks lessonIds={['2-2']} model={model} />
      {copy && <StarterBlock />}
    </>
  );
};

const PlaceBody = (): React.ReactNode => {
  const { beambox, first_project_guide: t } = useI18n();
  const mode = useFirstProjectGuideStore((state) => state.mode);
  const setCollapsed = useFirstProjectGuideStore((state) => state.setCollapsed);
  const preview = beambox.left_panel.label.preview;

  return (
    <>
      <p>{sprintf(t.place_text, { preview })}</p>
      {mode === 'physical' && (
        <Button
          onClick={() => {
            // the guide stays out of the way while the user takes the preview
            if (focusEditorControl(PREVIEW_BUTTON_ID)) setCollapsed(true);
          }}
        >
          {sprintf(t.show_preview, { preview })}
        </Button>
      )}
    </>
  );
};

const ReviewBody = (): React.ReactNode => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const pack = useFirstProjectGuideStore((state) => state.pack);

  return (
    <>
      {pack && machine && (
        <ul className={styles.summary}>
          <li>{`${machine.name} · ${getWorkarea(pack.model).label}`}</li>
          <li>{sprintf(t.material, { material: getPackCopy(pack).material })}</li>
          <li>{t.engraving_only}</li>
        </ul>
      )}
      <p>{t.review_check}</p>
      <p>
        {sprintf(t.review_text, {
          dashboard: lang.topbar.menu.dashboard,
          go: lang.tutorial.newInterface.start_work,
          start: lang.monitor.go,
        })}
      </p>
    </>
  );
};

const InspectBody = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const isPaused = useFirstProjectGuideStore((state) => state.isPaused);

  return (
    <>
      <p>{t.return_hint}</p>
      <p className={styles.question}>{t.result_question}</p>
      {isPaused && <p>{t.check_dashboard}</p>}
    </>
  );
};

const SuccessBody = (): React.ReactNode => {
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

const StepBody = (): React.ReactNode => {
  const step = useFirstProjectGuideStore((state) => state.step);

  return match(step)
    .with('safety', () => <SafetyBody />)
    .with('prepare', () => <PrepareBody />)
    .with('place', () => <PlaceBody />)
    .with('review', () => <ReviewBody />)
    .with('inspect', () => <InspectBody />)
    .with('success', () => <SuccessBody />)
    .exhaustive();
};

export default StepBody;

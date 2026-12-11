import React, { useEffect, useId, useRef, useState } from 'react';

import { Segmented } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match, P } from 'ts-pattern';

import { adorModels } from '@core/app/actions/beambox/constant';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { workareaConstants, workAreaSet } from '@core/app/constants/workarea-constants';
import useI18n from '@core/helpers/useI18n';
import type { ILang } from '@core/interfaces/ILang';

import styles from './FocusDemo.module.scss';
import HelpLinks from './HelpLinks';

/** Posters and stills taken from the films, served at runtime `assets/…` in both builds */
const MEDIA_DIR = 'assets/first-project-guide/focus';

/** The machine the demonstration shows when it is read without one: the labelled beamo II example */
const FOCUS_EXAMPLE_MODEL: WorkAreaModel = 'fbm2';

interface FocusLesson {
  /** Stem of the film under runtime `video/` (WebM, MP4 fallback); absent where no film is verified for focusing */
  film?: string;
  /** Shown before the film plays, and in its place when it cannot */
  poster?: string;
  /** The film shows the standard laser head of a model that also takes other heads */
  standardHead?: boolean;
  /** The model's shipped focus instructions, in order */
  steps: string[];
  /** beamo II only: material flat on the bed, probe lowered above it, lid closed (one per step) */
  stills?: string[];
}

/**
 * The focus demonstration for an exact model (docs/prd/first-engraving-onboarding.md §7, "Focus media
 * for the reading edition"). A model without a verified focus film gets the generic instruction;
 * an unknown model is never shown a nearest model's film.
 */
const getFocusLesson = (model: string, { withAutofocus = false } = {}, lang: ILang): FocusLesson => {
  const { calibration, first_project_guide: t } = lang;
  const film = (stem: string) => ({ film: stem, poster: `${MEDIA_DIR}/${stem}.jpg` });

  return match(model)
    .with('fbm2', () => ({
      film: 'bm2-focus',
      poster: `${MEDIA_DIR}/bm2-focus-2-probe.jpg`,
      standardHead: true,
      steps: [t.focus_place_material, calibration.beamo2_autofocus_material, t.focus_stow_probe],
      stills: [
        `${MEDIA_DIR}/bm2-focus-1-material.jpg`,
        `${MEDIA_DIR}/bm2-focus-2-probe.jpg`,
        `${MEDIA_DIR}/bm2-focus-3-lid.jpg`,
      ],
    }))
    .with('fbm1', () =>
      withAutofocus
        ? { ...film('autofocus'), steps: [calibration.please_refocus.beamo_af] }
        : { ...film('bm_focus'), steps: [calibration.please_refocus.beamo] },
    )
    .with(P.union('fbb1b', 'fbb1p'), () => ({ ...film('bb_focus'), steps: [calibration.please_refocus.beambox] }))
    .with('fhexa1', () => ({ ...film('bb2_focus'), steps: [calibration.please_refocus.hexa] }))
    .when(
      (value) => (adorModels as ReadonlySet<string>).has(value),
      () => ({ ...film('ador-focus-laser'), standardHead: true, steps: [calibration.ador_autofocus_material] }),
    )
    .otherwise(() => ({ steps: [t.focus_manual] }));
};

/** Model label of a recognized model (Ador for every Ador model id), never a fallback model's */
const modelLabelOf = (model: string): string | undefined => {
  if ((workAreaSet as ReadonlySet<string>).has(model)) return workareaConstants[model as WorkAreaModel].label;

  return (adorModels as ReadonlySet<string>).has(model) ? workareaConstants.ado1.label : undefined;
};

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface FocusDemoProps {
  /**
   * The exact model of the machine; leave it out when reading without a machine, which shows the
   * labelled beamo II example. An unrecognized model gets the generic instruction and no film.
   */
  model?: null | string;
  /**
   * Reviewed directions that replace the model's shipped ones, e.g. an approved starter pack's
   * `focusSteps`. Three of them keep the beamo II stills beside them.
   */
  steps?: ReadonlyArray<string>;
  /** `compact`: the checklist's View steps card. `page`: the first project guide's focus page. */
  variant: 'compact' | 'page';
}

/**
 * How to focus this model: its original focus film (muted, inline, played once when it comes into
 * view, never on reduced motion), the numbered instructions, the beamo II stills and the model's focus
 * article. The instructions stay on screen whatever happens to the film, and nothing here is a
 * condition for going on. One video element at most.
 */
const FocusDemo = ({ model, steps: reviewedSteps, variant }: FocusDemoProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const shownModel = model || FOCUS_EXAMPLE_MODEL;
  const [withAutofocus, setWithAutofocus] = useState(false);
  const [failedFilm, setFailedFilm] = useState<string>();
  const videoRef = useRef<HTMLVideoElement>(null);
  const captionId = useId();
  const lesson = getFocusLesson(shownModel, { withAutofocus }, lang);
  const { film } = lesson;
  const steps = reviewedSteps?.length ? reviewedSteps : lesson.steps;
  const isFailed = Boolean(film) && failedFilm === film;
  const stills = lesson.stills?.length === steps.length ? lesson.stills : undefined;
  // the page shows the stills beside the steps; the compact card only when they stand in for the film
  const showStills = Boolean(stills) && (variant === 'page' || isFailed);
  const helpModel = (adorModels as ReadonlySet<string>).has(shownModel) ? 'ado1' : shownModel;

  useEffect(() => {
    const video = videoRef.current;

    if (!video) return undefined;

    // play once, the first time it is in view; reduced motion leaves it on its poster
    let mayAutoplay = !prefersReducedMotion();
    const show = (isVisible: boolean) => {
      if (!isVisible) {
        video.pause();

        return;
      }

      if (!mayAutoplay) return;

      mayAutoplay = false;
      video.muted = true;
      // a refused autoplay keeps the poster and the controls
      Promise.resolve(video.play()).catch(() => {});
    };
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => show(entry.isIntersecting), { threshold: 0.5 })
        : undefined;
    const handleVisibility = () => {
      if (document.hidden) video.pause();
    };

    if (observer) observer.observe(video);
    else show(true);

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      video.pause();
    };
  }, [film, isFailed]);

  const fail = () => setFailedFilm(film);
  const caption = film ? sprintf(t.focus_caption, { model: modelLabelOf(shownModel) }) : undefined;

  return (
    <div className={classNames(styles.demo, styles[variant])} data-testid="focus-demo">
      {shownModel === 'fbm1' && (
        <Segmented
          block={variant === 'compact'}
          className={styles.accessory}
          onChange={(value) => setWithAutofocus(value === 'with')}
          options={[
            { label: lang.calibration.without_af, value: 'without' },
            { label: lang.calibration.with_af, value: 'with' },
          ]}
          value={withAutofocus ? 'with' : 'without'}
        />
      )}
      {film && !(isFailed && showStills) && (
        <figure className={styles.media}>
          <div className={styles.frame}>
            {isFailed ? (
              <img alt="" className={styles.poster} src={lesson.poster} />
            ) : (
              <video
                aria-labelledby={captionId}
                className={styles.video}
                controls
                key={film}
                muted
                onError={fail}
                playsInline
                poster={lesson.poster}
                preload="none"
                ref={videoRef}
              >
                <source src={`video/${film}.webm`} type="video/webm" />
                {/* the last source failing means neither codec could play */}
                <source onError={fail} src={`video/${film}.mp4`} type="video/mp4" />
              </video>
            )}
          </div>
          <figcaption className={styles.caption} id={captionId}>
            {caption}
          </figcaption>
        </figure>
      )}
      {isFailed && (
        <p className={styles.notice} role="status">
          {t.media_failed}
        </p>
      )}
      {showStills ? (
        <figure className={styles.media}>
          <ol className={classNames(styles.steps, styles.illustrated)}>
            {steps.map((step, index) => (
              <li key={step}>
                <img alt="" className={styles.still} loading="lazy" src={stills![index]} />
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <figcaption className={styles['sr-only']}>{t.focus_stills}</figcaption>
        </figure>
      ) : steps.length > 1 ? (
        <ol className={styles.steps}>
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      ) : (
        <p className={styles.instruction}>{steps[0]}</p>
      )}
      {lesson.standardHead && !reviewedSteps?.length && <p className={styles.note}>{t.focus_other_head}</p>}
      {(variant === 'page' || !film) && (
        <div className={styles.help}>
          <HelpLinks lessonIds={['2-2']} model={helpModel as WorkAreaModel} />
        </div>
      )}
    </div>
  );
};

export default FocusDemo;

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import {
  ArrowLeftOutlined,
  ExportOutlined,
  PlayCircleOutlined,
  ReloadOutlined,
  ZoomInOutlined,
} from '@ant-design/icons';
import { Button, Image, Input, Modal, Typography } from 'antd';
import { sprintf } from 'sprintf-js';

import { type SupportEvent, supportText } from '@core/helpers/error/supportEvent';
import { getHelpCenterURL } from '@core/helpers/help-center';
import i18n from '@core/helpers/i18n';
import type { GuideContent } from '@core/helpers/troubleshooting/content';
import { getGuide } from '@core/helpers/troubleshooting/guides';
import { guideText, guideUI } from '@core/helpers/troubleshooting/guideText';
import {
  type GuideProgress,
  readingPattern,
  startProgress,
  stepAt,
  validProgress,
} from '@core/helpers/troubleshooting/progress';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import { Copy } from './Copy';
import styles from './Guide.module.scss';
import { IncidentHeader } from './IncidentHeader';
import { panelExample } from './panelExample';
import SupportSteps from './SupportSteps';

// Only paired emphasis markers have meaning. React escapes all source text.
function Instruction({ link, text }: { link?: React.ReactNode; text: string }) {
  return (
    <p>
      {text.split('**').map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part))}
      {link && <> {link}</>}
    </p>
  );
}

function Example({ caption: original, choice, focus, id }: GuideContent['media'][string][number]) {
  const lang = useI18n();
  const ui = guideUI(lang);
  const caption = guideText(original, lang);
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [play, setPlay] = useState(false);

  if (failed) return <Typography.Text type="secondary">{ui.example_missing}</Typography.Text>;

  if (/^\d{12,}$/.test(id)) {
    return (
      <figure className={focus ? styles[focus] : undefined}>
        <Image
          alt={caption}
          aria-label={sprintf(ui.enlarge, caption)}
          onError={() => setFailed(true)}
          onKeyDown={(e) => {
            // The thumbnail may still hold focus while the preview opens.
            if (expanded && e.key === 'Escape') {
              e.stopPropagation();
              setExpanded(false);
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.currentTarget.click();
            }
          }}
          preview={{
            mask: <ZoomInOutlined />,
            maskClassName: styles.zoom,
            onVisibleChange: setExpanded,
            visible: expanded,
          }}
          role="button"
          src={`https://support.flux3dp.com/hc/article_attachments/${id}`}
          tabIndex={0}
        />
        {!choice && <figcaption>{caption}</figcaption>}
      </figure>
    );
  }

  if (!/^[\w-]{11}$/.test(id)) return null;

  if (!play) {
    return (
      <Button className={styles.play} icon={<PlayCircleOutlined />} onClick={() => setPlay(true)}>
        {caption}
      </Button>
    );
  }

  return (
    <iframe
      allowFullScreen
      className={styles.movie}
      referrerPolicy="strict-origin-when-cross-origin"
      src={`https://www.youtube-nocookie.com/embed/${id}`}
      title={caption}
    />
  );
}

interface GuideProps {
  code: number;
  event: SupportEvent;
  onCheck?: (checked: boolean) => void;
  onClose: () => void;
  onProgress?: (progress?: GuideProgress) => void;
  url: string;
}

export default function Guide({ code, event, onCheck, onClose, onProgress, url }: GuideProps) {
  const lang = useI18n();
  const flow = useMemo(() => getGuide(event.model, code), [event.model, code]);
  const [saved] = useState(() => {
    const value = event.checks?.[code];

    return flow && validProgress(value, flow) ? value : undefined;
  });
  const [progress, setProgress] = useState(() => flow && (saved ?? startProgress(flow)));
  const [review, setReview] = useState(!!saved);
  const answerId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest('section')?.parentElement?.scrollTo?.(0, 0);
  }, [progress?.answers, progress?.unsure, review]);

  if (!flow || !event.model || !progress) return null;

  const ui = guideUI(lang);
  const translate = (source: string) => guideText(source, lang);
  const chinese = i18n.getActiveLang() === 'zh-tw';
  const { answers, unsure, values } = progress;
  const current = stepAt(flow, answers);
  const previous = answers.at(-1);
  const hazard = code === 912;
  const step = unsure
    ? {
        choices: [],
        id: 'unsure',
        instruction: ui.unsure_hint,
        title: ui.unsure,
      }
    : current;
  // An optional final Mermaid line asks for the result after the example.
  const lines = translate(step.instruction).split('\n');
  const question = lines.length > 1 && /[?？]$/.test(lines.at(-1)!) ? lines.pop() : undefined;
  const emergency = step.id === 'emergency';
  const complete = ['clear', 'ok', 'ready'].includes(step.id);
  const canDefer = step.id === 'access' || step.id === 'filter';
  const fields = flow.readings?.[step.id] ?? [];
  const examples = flow.media[step.id] ?? [];
  const media = examples.filter((item) => !item.choice);
  const selected = flow.articleCode ?? code;
  const localized = getHelpCenterURL(selected, { key: event.model, lang: chinese ? 'zh-tw' : 'en-us' });
  const fallback = chinese && !localized;
  const article = localized ?? getHelpCenterURL(selected, { key: event.model, lang: 'en-us' }) ?? url;
  const anchor = flow.sections[current.id];
  // The Traditional Chinese Beambox II article kept the original Step 9 anchor.
  const section = chinese && anchor === 'bb2-920-step-9-run-task' ? '01JA7KTSMYGA3CD6799EBB25YC' : anchor;
  const maintenance = flow.articles?.[step.id];
  const tutorials: Record<string, string> = {
    clean: ui.clean_lens,
    dirty: event.model === 'fbm2' ? ui.coolant_fill : ui.coolant_change,
    distance: ui.focus,
    firmware: ui.firmware,
    original: ui.focus,
    rails: ui.lubricate,
    refill: ui.coolant_fill,
    screws: ui.lubricate,
    update: ui.firmware,
    updateUp: ui.firmware,
  };
  const destination = maintenance
    ? `https://support.flux3dp.com/hc/${chinese ? 'zh-tw' : 'en-us'}/articles/${maintenance}`
    : section
      ? article + '#' + section
      : article;
  const resource = maintenance
    ? (tutorials[step.id] ?? ui.article)
    : fallback
      ? ui.article_en
      : section
        ? code === 920 && current.id === 'status'
          ? ui.icon_reference
          : ui.article
        : lang.topbar.menu.help_center;
  const needsSupport = !step.choices.length && !emergency && !complete && step.id !== 'uncertain';
  const numeric = values.map((value) => (value ? Number(value.replace(',', '.')) : undefined));
  const fireCounts = hazard && fields.length === 2;
  const invalid = values.some(
    (v, index) =>
      v && (!readingPattern.test(v) || (fireCounts && (!Number.isInteger(numeric[index]) || Number(v) < 0))),
  );
  const reading = numeric[0];
  const hasBoth = numeric.length === 2 && numeric.every((n) => n !== undefined);
  const count = fireCounts && hasBoth && !invalid ? numeric[0]! + numeric[1]! : undefined;
  const minimum = event.model === 'fbm2' ? 1.5 : 3;
  const limit = event.model === 'fbm2' ? 3 : 4;
  const range = () => {
    if (count !== undefined) {
      if (step.id === 'count') return count < limit ? 0 : 1;

      return count === 0 ? 0 : 1;
    }

    if ((code === 900 || code === 902) && ['finalFlow', 'flow', 'retest'].includes(step.id) && reading !== undefined) {
      if (reading < 0) return 3;

      if (reading >= minimum) return 0;

      return reading === 0 ? 2 : 1;
    }
  };
  const suggested = range();
  const hasUnsureChoice = step.choices.some(
    ({ label, to }) => to === 'uncertain' || /(?:unsure|cannot|unable|unclear|unreadable|missing reading)/i.test(label),
  );
  const report = supportText({ ...event, checks: { ...event.checks, [code]: progress } }, lang).body;
  const save = (next: GuideProgress) => {
    setProgress(next);

    const withoutReadings = { ...next, values: [] };

    onProgress?.(validProgress(next, flow) ? next : withoutReadings);
  };
  const start = () => {
    if (hazard) onCheck?.(false);

    setReview(false);
    setProgress(startProgress(flow));
    onProgress?.();
  };
  const back = () => {
    if (unsure) {
      save({ ...progress, unsure: false });
    } else if (previous) {
      if (hazard) onCheck?.(false);

      save({ ...progress, answers: answers.slice(0, -1), values: previous.values });
    }
  };
  const choose = (choice: number) => {
    const target = step.choices[choice].to;

    if (hazard) onCheck?.(target === 'light' || target === 'clear');

    save({ ...progress, answers: [...answers, { choice, id: step.id, values: invalid ? [] : values }], values: [] });
  };

  const articleButton = (
    <Button
      className={maintenance ? styles.tutorial : undefined}
      icon={<ExportOutlined />}
      onClick={() => browser.open(destination)}
      type="link"
    >
      {resource}
    </Button>
  );

  return (
    <Modal
      centered
      className={styles.guide}
      footer={null}
      maskClosable={false}
      onCancel={onClose}
      open
      title={
        <IncidentHeader code={code} model={event.model}>
          {lang.recent_errors.guide}
        </IncidentHeader>
      }
      width={580}
    >
      {review ? (
        <section>
          <h3 ref={heading} tabIndex={-1}>
            {ui.review}
          </h3>
          <p>{hazard ? ui.fire_review : ui.review_hint}</p>
          <div className={styles.review}>{report}</div>
          <div className={styles.choices}>
            {!hazard && (
              <Button onClick={() => setReview(false)} type="primary">
                {sprintf(ui.continue_from, answers.length + 1)}
              </Button>
            )}
            <Button onClick={start}>{hazard ? ui.check_again : lang.initialize.welcome.start_over}</Button>
          </div>
        </section>
      ) : (
        <section key={step.id}>
          <div className={styles.step}>
            <Typography.Text type="secondary">{sprintf(ui.step, answers.length + 1)}</Typography.Text>
            {!emergency && !maintenance && articleButton}
          </div>
          <h3 ref={heading} tabIndex={-1}>
            {translate(step.title)}
          </h3>
          <Instruction link={maintenance ? articleButton : undefined} text={lines.join('\n')} />
          {media?.length > 0 && (
            <div className={styles.media}>
              {media.map((item) => (
                <Example key={item.id} {...item} />
              ))}
            </div>
          )}
          {fields.length > 0 && (
            <details className={styles.record}>
              <summary>{ui.add_readings}</summary>
              <fieldset className={styles.fields}>
                {fields.map((field, i) => (
                  <label key={field}>
                    {translate(field)}
                    <Input
                      inputMode="decimal"
                      maxLength={12}
                      onChange={(e) =>
                        save({
                          ...progress,
                          values: fields.map((_, ix) => (i === ix ? e.target.value : (values[ix] ?? ''))),
                        })
                      }
                      value={values[i] ?? ''}
                    />
                  </label>
                ))}
                {invalid && <div role="alert">{fireCounts ? ui.count_invalid : ui.reading_invalid}</div>}
              </fieldset>
            </details>
          )}
          {count !== undefined && <div role="status">{sprintf(ui.total, count)}</div>}
          {suggested !== undefined && !invalid && (
            <small>{sprintf(ui.suggested, translate(step.choices[suggested].label))}</small>
          )}
          {question && <div className={styles.question}>{question}</div>}
          <div className={styles.choices}>
            {step.choices.map((choice, index) => {
              const label = translate(choice.label);
              const photo = examples.find((item) => item.choice === choice.label);
              const panel = panelExample(code, step.id, choice.label);
              const clue = panel?.hint ?? photo?.caption;
              const clueId = clue ? `${answerId}-${index}` : undefined;
              const button = (
                <Button
                  aria-describedby={clueId}
                  aria-label={label}
                  disabled={
                    choice.to !== 'emergency' &&
                    (invalid ||
                      (suggested !== undefined && suggested !== index && !/unable|unclear|cannot/i.test(choice.label)))
                  }
                  key={choice.label}
                  onClick={() => choose(index)}
                >
                  {panel && (
                    <span aria-hidden className={styles.panelIcon}>
                      <panel.Icon />
                    </span>
                  )}
                  <span>
                    <span>{label}</span>
                    {clue && (
                      <span className={styles.clue} id={clueId}>
                        {translate(clue)}
                      </span>
                    )}
                  </span>
                </Button>
              );

              return photo ? (
                <div className={styles.comparison} key={choice.label}>
                  <Example {...photo} />
                  {button}
                </div>
              ) : (
                button
              );
            })}
            {step.choices.length > 0 && step.id !== 'safety' && !hasUnsureChoice && (
              <Button
                disabled={invalid}
                onClick={() => {
                  if (hazard) onCheck?.(false);

                  save({ ...progress, unsure: true });
                }}
                type="text"
              >
                {ui.not_sure}
              </Button>
            )}
            {canDefer && (
              <Button onClick={onClose} type="text">
                {ui.check_later}
              </Button>
            )}
          </div>
          {needsSupport && <SupportSteps chinese={chinese} report={report} />}
        </section>
      )}
      <div className={styles.controls}>
        {!review && (answers.length > 0 || unsure) && !emergency && (
          <>
            <Button icon={<ArrowLeftOutlined />} onClick={back} type="text">
              {lang.initialize.back}
            </Button>
            <Button
              aria-label={lang.initialize.welcome.start_over}
              icon={<ReloadOutlined />}
              onClick={start}
              title={lang.initialize.welcome.start_over}
              type="text"
            />
          </>
        )}
        {(review || (!emergency && !needsSupport)) && !invalid && <Copy text={report} />}
        {!review && !step.choices.length && (
          <Button onClick={onClose} type="primary">
            {lang.alert.close}
          </Button>
        )}
      </div>
    </Modal>
  );
}

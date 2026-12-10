import React from 'react';

import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from '../ConnectionPage.module.scss';

interface GuideStepsProps {
  numberedByIndex?: boolean;
  steps: string[];
  suffix?: React.ReactNode;
}

const prefix = /^(\d+[.．、])\s*/;

const GuideSteps = ({ numberedByIndex, steps, suffix }: GuideStepsProps) => (
  <ol className={styles.tutorial}>
    {steps.map((step, index) => {
      const marker = numberedByIndex ? '' : (step.match(prefix)?.[0] ?? '');

      return (
        <li key={index}>
          <span aria-hidden>{marker.trim() || `${index + 1}.`}</span>{' '}
          <span>
            {step.slice(marker.length)}
            {index === steps.length - 1 && suffix}
          </span>
        </li>
      );
    })}
  </ol>
);

interface GuideAnswerProps {
  /** The text sends the user to FLUX Support: give them the way there, as the Help menu's "Contact Us" does */
  contactSupport?: boolean;
  text: string;
}

/** Only numbered lines get a hanging marker. Plain help paragraphs keep their text and position. */
export const GuideAnswer = ({ contactSupport, text }: GuideAnswerProps) => {
  const { menu: tMenu } = useI18n().topbar;

  return (
    <div className={styles.collapse}>
      {text.split('\n').map((line, index) => {
        const marker = line.match(prefix)?.[0];

        return marker ? (
          <p className={styles.numbered} key={index}>
            <span>{marker.trim()}</span> <span>{line.slice(marker.length)}</span>
          </p>
        ) : (
          <p key={index}>{line}</p>
        );
      })}
      {contactSupport && (
        <p>
          <a
            className={styles.link}
            href={tMenu.link.contact_us}
            onClick={(e) => {
              e.preventDefault();
              browser.open(tMenu.link.contact_us);
            }}
          >
            {tMenu.contact}
          </a>
        </p>
      )}
    </div>
  );
};

export default GuideSteps;

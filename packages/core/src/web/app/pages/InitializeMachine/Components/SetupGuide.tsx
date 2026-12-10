import React from 'react';

import classNames from 'classnames';

import styles from '../ConnectionPage.module.scss';

interface SetupGuideProps {
  announceTitle?: boolean;
  children: React.ReactNode;
  media?: React.ReactNode;
  title: React.ReactNode;
}

const SetupGuide = ({ announceTitle, children, media, title }: SetupGuideProps) => (
  <div className={classNames(styles.guide, { [styles.illustrated]: media })}>
    <h1 aria-live={announceTitle ? 'polite' : undefined} className={styles.title}>
      {title}
    </h1>
    {media && <div className={styles.media}>{media}</div>}
    <div className={styles.text}>{children}</div>
  </div>
);

export default SetupGuide;

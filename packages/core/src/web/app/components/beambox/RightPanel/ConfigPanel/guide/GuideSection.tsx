import React, { useId } from 'react';

import styles from './GuideSection.module.scss';

interface GuideSectionProps {
  children: React.ReactNode;
  hint?: string;
  title: string;
}

const GuideSection = ({ children, hint, title }: GuideSectionProps) => {
  const id = useId();

  return (
    <section aria-labelledby={id} className={styles.section}>
      <h4 id={id}>{title}</h4>
      {hint && <div className={styles.hint}>{hint}</div>}
      {children}
    </section>
  );
};

export default GuideSection;

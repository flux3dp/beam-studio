import React from 'react';

import styles from './GoogleFontsPanel.module.scss';

export type HeadingArt = Record<string, { d: string; sample?: string; viewBox: string }>;

// FLUX Go draws these particular words as outlines. Translations that differ from the
// specimen must keep their own spelling, even between Traditional and Simplified Chinese.
const FontCategoryLabel = ({ art, label, value }: { art?: HeadingArt; label: string; value: string }) => {
  const glyphs = art?.[value];

  if (!glyphs || (glyphs.sample && glyphs.sample !== label)) {
    return (
      <span className={styles.nativeLabel} data-style-label={value}>
        {label}
      </span>
    );
  }

  return (
    <span className={styles.headingArt} data-style-label={value}>
      <span className={styles.headingText}>{label}</span>
      <svg
        aria-hidden="true"
        fill="currentColor"
        focusable="false"
        preserveAspectRatio={glyphs.sample === 'Innovative' ? 'none' : undefined}
        viewBox={glyphs.viewBox}
      >
        <path d={glyphs.d} />
      </svg>
    </span>
  );
};

export default FontCategoryLabel;

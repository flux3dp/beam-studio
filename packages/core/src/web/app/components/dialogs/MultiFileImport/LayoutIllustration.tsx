import React from 'react';

import styles from './index.module.scss';

// Schematics for the two choices. The files themselves have not been decoded at this point.
export default function LayoutIllustration({ nesting, separate }: { nesting: boolean; separate: boolean }) {
  return (
    <svg aria-hidden="true" className={styles.illustration} fill="none" strokeLinejoin="round" viewBox="0 0 128 64">
      {separate ? (
        <>
          <g className={styles.sheet}>
            <rect height="40" rx="4" width="64" x="50" y="4" />
            <rect height="40" rx="4" width="64" x="32" y="12" />
            <rect height="40" rx="4" width="64" x="14" y="20" />
          </g>
          <g className={styles.artwork}>
            <path d="M102 12h5v24h-5z" />
            <path d="M84 20a12 12 0 0 1 0 24Z" />
            <path d="M24 28h12v12h32v12H24Z" />
          </g>
        </>
      ) : (
        <>
          <rect className={styles.sheet} height="56" rx="4" width="100" x="14" y="4" />
          <g className={styles.artwork}>
            <path d="M22 12h12v12h32v12H22Z" />
            {nesting ? (
              <>
                <path d="M38 12h44v8H38Z" />
                <circle cx="94" cy="24" r="12" />
                <path d="M70 24h8v12h-8Z" />
              </>
            ) : (
              <>
                <circle cx="82" cy="24" r="12" />
                <path d="M22 40h44v8H22Z" />
                <path d="M98 12h8v12h-8Z" />
              </>
            )}
          </g>
          {!nesting && (
            <path d="M22 12h44v24H22zM70 12h24v24H70z" opacity=".6" stroke="currentColor" strokeDasharray="2 2" />
          )}
        </>
      )}
    </svg>
  );
}

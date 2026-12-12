import React from 'react';

import styles from './ShapeTransform.module.scss';

interface ModeGlyphProps {
  deform?: boolean;
  label: string;
}

export default function ModeGlyph({ deform = false, label }: ModeGlyphProps) {
  const [, name, count] = label.match(/^(.*?)\s*[（(]([^()（）]+)[)）]$/u) ?? [];
  const points = deform
    ? [0, 6, 12, 18].flatMap((row) => [5, 3, 7, 5].map((y, column) => [4 + 10 * column, y + row]))
    : [
        [7, 7],
        [31, 3],
        [35, 24],
        [3, 24],
      ];

  return (
    <>
      <svg aria-hidden fill="none" height="28" viewBox="0 0 38 28" width="40">
        <path
          d={
            deform
              ? 'M4 5C16 -2 22 12 34 5V23C22 30 16 16 4 23Z M4 11C16 4 22 18 34 11 M4 17C16 10 22 24 34 17 M14 3V21 M24 7V25'
              : 'M7 7 31 3 35 24 3 24Z'
          }
          stroke="currentColor"
          strokeWidth="1.3"
        />
        {points.map(([x, y]) => (
          <circle cx={x} cy={y} fill="currentColor" key={x + '-' + y} r={deform ? 1.7 : 2.4} />
        ))}
      </svg>
      <span className={styles.caption}>
        {name ?? label}
        {count && <span>{count}</span>}
      </span>
    </>
  );
}

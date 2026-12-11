import React from 'react';

import type { GlyphKind } from './types';

/**
 * One line-drawn glyph per object type, drawn for 16 px: a 16-unit box, 1.5-unit round strokes,
 * the art kept inside 2.5–13.5 so every type reads at the same optical size. The stroke takes the
 * row's colour (the object's layer colour).
 */
const paths: Record<GlyphKind, React.ReactNode> = {
  ellipse: <ellipse cx="8" cy="8" rx="5.5" ry="4.5" />,
  group: (
    <>
      <path d="M2.5 5V3.5a1 1 0 0 1 1-1H5m6 0h1.5a1 1 0 0 1 1 1V5m0 6v1.5a1 1 0 0 1-1 1H11m-6 0H3.5a1 1 0 0 1-1-1V11" />
      <rect height="5.5" rx="1" width="5.5" x="5.25" y="5.25" />
    </>
  ),
  image: (
    <>
      <rect height="10" rx="1.5" width="11" x="2.5" y="3" />
      <path d="m2.75 11.25 3.5-3.5 2.75 2.75 1.5-1.5 2.75 2.75" />
      <circle cx="10.25" cy="6" r=".75" />
    </>
  ),
  imported: (
    <>
      <path d="M4 2.5h5l3 3v8H4Z" />
      <path d="M9 2.5v3h3" />
    </>
  ),
  line: <path d="m3 13 10-10" />,
  passThrough: <path d="M2.5 8h11M10 4.5 13.5 8 10 11.5M2.5 4.5v7" />,
  path: <path d="M2.5 11.5C4 5 6.5 4.5 8 8s4 3 5.5-3.5" />,
  polygon: <path d="m8 2.5 5.5 4-2.1 6.5H4.6L2.5 6.5Z" />,
  rect: <rect height="9" rx="1.5" width="11" x="2.5" y="3.5" />,
  text: <path d="M3.5 3.75h9M8 3.75v8.5" />,
  textBox: (
    <>
      <rect height="11" rx="1.5" width="11" x="2.5" y="2.5" />
      <path d="M5.5 5.75h5M8 5.75v4.5" />
    </>
  ),
  textPath: (
    <>
      <path d="M2.5 13c2.5-2 8.5-2 11 0" />
      <path d="M5 3.25h6M8 3.25v6" />
    </>
  ),
};

interface TypeGlyphProps {
  className?: string;
  kind: GlyphKind;
}

const TypeGlyph = ({ className, kind }: TypeGlyphProps): React.JSX.Element => (
  <svg
    aria-hidden="true"
    className={className}
    fill="none"
    focusable="false"
    height="1em"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="1.5"
    viewBox="0 0 16 16"
    width="1em"
  >
    {paths[kind]}
  </svg>
);

export default TypeGlyph;

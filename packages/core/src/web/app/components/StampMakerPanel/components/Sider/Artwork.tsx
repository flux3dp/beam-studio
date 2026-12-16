import React from 'react';

import { getPalette } from '@core/helpers/designTokens';

import type { StampOptions } from '../../store/types';

type Profile = StampOptions['profile'];

// The shared setting illustration uses a light background in both appearances.
const palette = getPalette('light');
const glyph = 'M-16-17H8V-10H-8V-3H4V4H-8V17H-16ZM13 2L15.6 7.4L21 10L15.6 12.6L13 18L10.4 12.6L5 10L10.4 7.4Z';

const slopes = {
  broad: 'Q11 0 22 18',
  linear: 'L22 18',
  steep: 'Q11 18 22 18',
};

function Shoulder({ profile }: { profile: Profile }) {
  return (
    <>
      <path d="M-14 0H0V18H30V24H-14Z" fill={palette.divider} fillOpacity=".4" stroke="none" />
      <path d={`M0 0${slopes[profile]}H0Z`} fill="currentColor" fillOpacity=".23" stroke="none" />
      <path d="M-14 0H0M22 18H30M0 3V18" stroke="currentColor" strokeOpacity=".55" strokeWidth="1.3" />
      <path d={`M0 0${slopes[profile]}`} stroke="currentColor" strokeWidth="2" />
    </>
  );
}

export function ProfileIcon({ profile }: { profile: Profile }) {
  return (
    <svg aria-hidden fill="none" height="26" strokeLinecap="round" viewBox="-16 -2 48 27" width="46">
      <Shoulder profile={profile} />
    </svg>
  );
}

const icons = {
  bevel: <path d="M3 19V5H9L19 15H21V19ZM9 5V15H19" />,
  binary: (
    <>
      <rect height="16" rx="2" width="16" x="4" y="4" />
      <path d="M12 4V20H6Q4 20 4 18V6Q4 4 6 4Z" fill="currentColor" />
    </>
  ),
  cut: (
    <>
      <path d="M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15" />
      <rect height="10" width="10" x="7" y="7" />
    </>
  ),
  flip: <path d="M12 3V6M12 10V14M12 18V21M8 6L2 18H8ZM16 6L22 18H16Z" />,
  invert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3A9 9 0 0 0 12 21Z" fill="currentColor" />
    </>
  ),
  margin: (
    <>
      <rect height="18" rx="2" strokeDasharray="3 3" width="18" x="3" y="3" />
      <rect height="10" rx="1" width="10" x="7" y="7" />
    </>
  ),
  padding: (
    <>
      <rect height="18" rx="3" width="18" x="3" y="3" />
      <rect height="10" rx="1" strokeDasharray="2 3" width="10" x="7" y="7" />
    </>
  ),
  profile: <path d="M3 5H8Q10 5 12 11T19 17H21M3 19H21M3 5V19" />,
  threshold: <path d="M3 19H21M5 15V12M9 15V7M13 15V4M17 15V9M21 15V13" />,
  widening: <path d="M10 4H14V20H10ZM7 12H2M5 9L2 12L5 15M17 12H22M19 9L22 12L19 15" />,
};

export type Topic = keyof typeof icons;

export function ParameterIcon({ topic }: { topic: Topic }) {
  return (
    <svg
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      {icons[topic]}
    </svg>
  );
}

const arrow = <path d="M104 44H136M129 37L136 44L129 51" stroke={palette.success} />;
const shades = [
  palette['canvas-bed'],
  palette.divider,
  palette['control-border'],
  palette['text-secondary'],
  palette.text,
];
const diagrams = {
  bevel: (
    <>
      <path d="M14 70H226V59H178L137 20H103L62 59H14Z" fill={palette['surface-selected']} />
      <path d="M137 20L178 59H137Z" fill={palette.focus} fillOpacity=".18" stroke={palette.focus} />
      <path d="M145 20H178V51" strokeDasharray="3 4" />
      <path d="M138 37H178M144 31L138 37L144 43M172 31L178 37L172 43" stroke={palette.success} />
    </>
  ),
  binary: (
    <>
      {shades.map((fill, i) => (
        <rect fill={fill} height="46" key={fill} stroke="none" width="16" x={14 + 16 * i} y="21" />
      ))}
      <rect height="46" rx="2" width="80" x="14" y="21" />
      {arrow}
      <rect fill={palette['canvas-bed']} height="46" rx="2" width="80" x="146" y="21" />
      <path d="M194 21H226V67H194Z" fill={palette.text} />
    </>
  ),
  cut: (
    <>
      <rect fill={palette.text} height="52" rx="2" stroke="none" width="80" x="14" y="18" />
      <path d={glyph} fill={palette['canvas-bed']} stroke="none" transform="translate(54 44) scale(-1 1)" />
      {arrow}
      <rect fill={palette.text} height="52" rx="2" stroke="none" width="80" x="146" y="18" />
      <path d={glyph} fill={palette['canvas-bed']} stroke="none" transform="translate(186 44) scale(-1 1)" />
      <rect height="52" stroke={palette.danger} strokeWidth="2.5" width="80" x="146" y="18" />
    </>
  ),
  flip: (
    <>
      <g fill={palette['text-secondary']} stroke="none" transform="translate(58 44) scale(-1.5 1.5)">
        <path d={glyph} />
      </g>
      {arrow}
      <g fill={palette.danger} stroke="none" transform="translate(182 44) scale(1.5)">
        <path d={glyph} />
      </g>
    </>
  ),
  invert: (
    <>
      <rect fill={palette['canvas-bed']} height="46" rx="4" width="58" x="6" y="21" />
      <path d={glyph} fill={palette.text} stroke="none" transform="translate(35 44) scale(-1 1)" />
      <path d="M70 44H85M80 39L85 44L80 49M155 44H170M165 39L170 44L165 49" stroke={palette.success} />
      <rect fill={palette.text} height="46" rx="4" width="58" x="91" y="21" />
      <path d={glyph} fill={palette['canvas-bed']} stroke="none" transform="translate(120 44) scale(-1 1)" />
      <rect fill={palette['canvas-bed']} height="46" rx="4" width="58" x="176" y="21" />
      <path d={glyph} fill={palette.danger} stroke="none" transform="translate(205 44)" />
    </>
  ),
  margin: (
    <>
      <path d="M22 70H218V52H157L125 22H93L61 52H22Z" fill={palette['surface-selected']} />
      <path d="M157 17V51M218 17V51" strokeDasharray="3 4" />
      <path d="M157 32H218M163 26L157 32L163 38M212 26L218 32L212 38" stroke={palette.success} />
    </>
  ),
  padding: (
    <>
      {[false, true].map((ink, index) => (
        <g key={String(ink)} transform={`translate(${index * 116 + 62} 44)`}>
          <rect fill={palette['canvas-bed']} height="64" rx="6" stroke={palette.divider} width="96" x="-48" y="-32" />
          <rect
            height="48"
            rx="2"
            stroke={ink ? palette.danger : palette['text-secondary']}
            strokeDasharray={ink ? undefined : '3 4'}
            strokeWidth={ink ? 7 : 1.5}
            width="80"
            x="-40"
            y="-24"
          />
          <path d={glyph} fill={palette.danger} stroke="none" />
        </g>
      ))}
    </>
  ),
  profile: (
    <g color={palette.focus}>
      {(['linear', 'broad', 'steep'] as const).map((profile, i) => (
        <g key={profile} transform={`translate(${30 + 80 * i} 24) scale(1.45)`}>
          <Shoulder profile={profile} />
        </g>
      ))}
    </g>
  ),
  threshold: (
    <>
      {shades.map((fill, i) => (
        <rect fill={fill} height="26" key={fill} stroke="none" width="40" x={20 + i * 40} y="14" />
      ))}
      <rect height="26" rx="2" width="200" x="20" y="14" />
      <path d="M20 48H220V74H20Z" fill={palette['canvas-bed']} />
      <path d="M140 48H220V74H140Z" fill={palette.text} />
      <path d="M140 8V80" stroke={palette.focus} strokeWidth="3" />
    </>
  ),
  widening: (
    <>
      <path d="M16 70H224V58H180L154 22H86L60 58H16Z" fill={palette['surface-selected']} />
      <path d="M103 22V58M137 22V58" strokeDasharray="3 4" />
      <path d="M86 22H154" stroke={palette.focus} strokeWidth="4" />
      <path d="M77 31H48M54 25L48 31L54 37M163 31H192M186 25L192 31L186 37" stroke={palette.success} />
    </>
  ),
};

export function Diagram({ topic }: { topic: Topic }) {
  return (
    <svg
      aria-hidden
      fill="none"
      stroke={palette['text-secondary']}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 240 88"
      width="100%"
    >
      {diagrams[topic]}
    </svg>
  );
}

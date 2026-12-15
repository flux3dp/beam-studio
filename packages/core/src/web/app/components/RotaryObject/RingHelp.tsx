import React from 'react';

import { sprintf } from 'sprintf-js';

import SettingHelp from '@core/app/components/settings/shared/components/SettingHelp';
import { radians, type Ring, signedTilt } from '@core/app/svgedit/rotary/ring';
import useI18n from '@core/helpers/useI18n';
import type { ILang } from '@core/interfaces/ILang';

import styles from './index.module.scss';

type Topic = 'offset' | keyof ILang['rotary_object']['ring_help'];

interface Props {
  htmlFor?: string;
  ring: Ring;
  title: string;
  topic: Topic;
}

const icons: Record<Exclude<Topic, 'entry'>, string> = {
  focus: 'M2 17 22 7M2 21h7M15 3h7M12 4v16m-3-3 3 3 3-3M9 7l3-3 3 3',
  inner: 'M5 12h14m-3-3 3 3-3 3M8 9l-3 3 3 3M3 8a10 10 0 0 1 18 0M3 16a10 10 0 0 0 18 0',
  minimum: 'M2 18h20M2 18 21 6M12 12a12 12 0 0 1 2 6M18 2v5h4',
  offset: 'M2 12h20M6 8l-4 4 4 4M18 8l4 4-4 4M12 3v5m0 8v5',
  outer: 'M2 7V2m20 5V2M2 5h20M5 15a7 7 0 1 0 14 0 7 7 0 1 0-14 0',
  perimeter: 'M21 12a9 9 0 1 1-3-7M18 1v5h-5M6 12a6 6 0 1 0 12 0 6 6 0 1 0-12 0',
  size: 'M2 14h20v7H2zM6 14v3m4-3v2m4-2v3m4-3v2M6 8a6 6 0 1 1 12 0v3H6z',
  surface: 'M2 9a10 5 0 1 0 20 0 10 5 0 1 0-20 0M2 9v6a10 5 0 0 0 20 0V9M6 9a6 2 0 1 0 12 0 6 2 0 1 0-12 0',
  thickness: 'M4 21V3h16v18M8 21V7h8v14M2 11h8M14 11h8',
  tilt: 'M2 19h20M2 19 20 5M13 11a14 14 0 0 1 3 8',
  warp: 'M3 6h18M3 3v6M21 3v6M6 18h12M9 15l-3 3 3 3m6-6 3 3-3 3',
  width: 'M5 2v20M19 2v20M5 12h14M9 8l-4 4 4 4M15 8l4 4-4 4',
};

const accent = 'var(--measure, var(--bs-action, currentColor))';
const arrow = (x: number, y: number, length: number) => (
  <path
    d={'M' + x + ' ' + y + 'h' + length + 'm-5-4 5 4-5 4M' + (x + 5) + ' ' + (y - 4) + 'l-5 4 5 4'}
    stroke={accent}
    strokeWidth="2.4"
  />
);

// Cross-section of a ring along the spindle. The higher opening faces the incoming ray.
const section = (ring: Ring, topic: Topic) => {
  const horizontal = topic === 'width' || topic === 'offset';
  const pitch = horizontal ? 0 : ring.tilt;
  const angle = radians(pitch);
  const direction = horizontal || ring.entry === 'left' ? 1 : -1;
  const focus = topic === 'focus';
  const rise = 27 * Math.sin(angle);
  const base = 14 * Math.cos(angle);
  const mid = Math.sin(angle) * 14;
  const run = 27 * Math.cos(angle);
  const reach = Math.min(88, 40 / Math.sin(angle));
  const arc = Math.min(56, reach - 4);

  return (
    <g transform={'translate(120 44) scale(' + direction + ' 1)'}>
      <path d="M-98 0H98" opacity=".45" strokeDasharray="4 4" />
      <g transform={'rotate(' + pitch + ')'}>
        <path d="M-34-24h68v10h-68zM-34 14h68v10h-68z" fill="currentColor" fillOpacity=".12" />
        <path d="M-40 0H40" />
        {topic === 'width' && (
          <>
            <path d="M-34-28v56m68-56v56" strokeDasharray="3 3" />
            {arrow(-34, 0, 68)}
          </>
        )}
        {topic === 'offset' && (
          <>
            <path d="M0-34V34" strokeDasharray="3 3" />
            <path d="M6 14h21" stroke={accent} strokeWidth="5" />
            {arrow(-18, 0, 36)}
          </>
        )}
        {topic === 'entry' && <path d="M-34-22v44m-15-22h-12m7-5 5 5-5 5" stroke={accent} strokeWidth="3" />}
        {focus && <path d="M-27 14h54" stroke={accent} strokeWidth="4" />}
      </g>
      {(topic === 'tilt' || topic === 'minimum') && (
        <g stroke={accent}>
          <path d="M-39 0H-88" strokeDasharray="3 3" />
          <path d={'M0 0H' + -reach} transform={'rotate(' + pitch + ')'} />
          <path
            d={'M' + -arc + ' 0A' + arc + ' ' + arc + ' 0 0 1 ' + -arc * Math.cos(angle) + ' ' + -arc * Math.sin(angle)}
          />
          {topic === 'minimum' && <path d={'M' + (-mid - run) + ' -40V' + (base - rise) + 'm-4-6 4 6 4-6'} />}
        </g>
      )}
      {focus && (
        <g stroke={accent}>
          <path
            d={'M' + (-mid - run) + ' ' + (base - rise) + 'H80M' + (run - mid) + ' ' + (base + rise) + 'H80'}
            strokeDasharray="3 3"
          />
          <path d={'M72 ' + (base - rise) + 'v' + 2 * rise} strokeWidth="3" />
          <circle cx="72" cy={base - rise} fill={accent} r="2" />
          <circle cx="72" cy={base + rise} fill={accent} r="2" />
        </g>
      )}
    </g>
  );
};

const diagram = ({ ring, topic }: Pick<Props, 'ring' | 'topic'>) => {
  const inner = ring.surface === 'inner';

  if (topic === 'warp') {
    const run = 56 * Math.cos(radians(ring.tilt));
    const rise = 56 * Math.sin(radians(ring.tilt));

    return (
      <g transform={'translate(120 66) scale(' + (ring.entry === 'left' ? -1 : 1) + ' 1)'}>
        <path d={'M-28 0h56M-28 0l' + run + ' ' + -rise} strokeWidth="3" />
        <path d={'M-28 0v14M' + (run - 28) + ' ' + -rise + 'V14'} strokeDasharray="3 3" />
        {arrow(-28, 12, run)}
        <path d="M-28 0h56" stroke={accent} strokeWidth="4" transform={'rotate(' + -ring.tilt + ' -28 0)'} />
      </g>
    );
  }

  if (topic === 'surface') {
    return (
      <>
        <path
          d="M60 28v30a60 19 0 0 0 120 0V28a60 19 0 0 1-120 0Z"
          fill={inner ? 'currentColor' : accent}
          fillOpacity={inner ? 0.08 : 0.45}
        />
        <ellipse cx="120" cy="28" rx="60" ry="19" />
        <ellipse cx="120" cy="28" fill={inner ? accent : 'none'} fillOpacity=".4" rx="47" ry="12" />
        <path d="M73 28a47 12 0 0 1 94 0" stroke={inner ? accent : 'currentColor'} strokeWidth={inner ? 4 : 1.8} />
        {!inner && <path d="M60 44a60 19 0 0 0 120 0" stroke={accent} strokeWidth="4" />}
      </>
    );
  }

  if (!['inner', 'outer', 'perimeter', 'size', 'thickness'].includes(topic)) return section(ring, topic);

  return (
    <>
      <g transform="translate(54 44)">
        <path d="M-42-13v26a42 16 0 0 0 84 0v-26" fill="currentColor" fillOpacity=".08" />
        <ellipse cy="-13" fill="var(--bs-surface-raised,white)" rx="42" ry="16" />
        <ellipse cy="-13" fill="currentColor" fillOpacity=".15" rx="31" ry="10" />
        {(topic === 'inner' || topic === 'size') && arrow(-31, -13, 62)}
        {topic === 'outer' && (
          <>
            <path d="M-42 13v22m84-22v22" strokeDasharray="3 3" />
            {arrow(-42, 32, 84)}
          </>
        )}
        {topic === 'thickness' && <path d="M31-13h11" stroke={accent} strokeWidth="4" />}
        {topic === 'perimeter' && (
          <path d={inner ? 'M-31-13a31 10 0 0 1 62 0' : 'M-42 0a42 16 0 0 0 84 0'} stroke={accent} strokeWidth="3" />
        )}
      </g>
      <path d="M108 44h16m-5-5 5 5-5 5" opacity=".65" />
      <g transform="translate(60 0)">
        <path
          d="M84 44a36 36 0 1 0 72 0 36 36 0 1 0-72 0M96 44a24 24 0 1 0 48 0 24 24 0 1 0-48 0"
          fill="currentColor"
          fillOpacity=".1"
          fillRule="evenodd"
        />
        {topic === 'perimeter' && <circle cx="120" cy="44" r={inner ? 24 : 36} stroke={accent} strokeWidth="4" />}
        {topic === 'inner' && arrow(96, 44, 48)}
        {topic === 'outer' && arrow(84, 44, 72)}
        {topic === 'thickness' && (
          <>
            <path d="M144 41h12v6h-12z" fill={accent} stroke={accent} />
            <path d="M150 36l14-14h9" stroke={accent} />
            <circle cx="150" cy="36" fill={accent} r="2" stroke={accent} />
          </>
        )}
        {topic === 'size' && (
          <>
            <path d="M72 38h96v12H72z" fill="var(--bs-surface-raised,white)" />
            <path d="M72 38v4m12-4v6m12-6v12m12-12v6m12-6v4m12-4v6m12-6v12m12-12v6m12-6v4" />
            {arrow(96, 55, 48)}
          </>
        )}
      </g>
    </>
  );
};

export default function RingHelp({ htmlFor, ring, title, topic }: Props) {
  const { beambox, rotary_object: t } = useI18n();

  return (
    <SettingHelp
      ariaLabel={sprintf(beambox.right_panel.laser_panel.parameter_help, title)}
      illustration={
        <svg
          aria-hidden
          className={styles.diagram}
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
          viewBox="0 0 240 88"
          width="100%"
        >
          {diagram({ ring, topic })}
        </svg>
      }
      inBody
      label={title}
      tooltip={topic === 'offset' ? t.offset_hint : t.ring_help[topic]}
    >
      <svg
        aria-hidden
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
        viewBox="0 0 24 24"
      >
        {topic === 'entry' ? (
          <g transform={'rotate(' + -signedTilt(ring) + ' 12 12)'}>
            <path d="M2 12h20M9 5h6v2H9zM9 17h6v2H9z" />
            <circle cx={ring.entry === 'left' ? 2 : 22} cy="12" fill={accent} r="1.8" stroke={accent} />
          </g>
        ) : (
          <path d={icons[topic]} />
        )}
      </svg>
      <span className={styles.name}>{htmlFor ? <label htmlFor={htmlFor}>{title}</label> : title}</span>
    </SettingHelp>
  );
}

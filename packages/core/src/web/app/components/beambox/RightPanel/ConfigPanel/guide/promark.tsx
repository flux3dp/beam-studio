import React from 'react';

const blue = '#1476df';
const teal = '#008479';
const amber = '#df792f';
const muted = '#a5b6c9';
const paper = '#dfebf7';
const next = <path d="M108 44h24m-7-7 7 7-7 7" />;
const fillSamples = (
  <g fill={paper} stroke={muted}>
    <rect height="58" rx="5" width="78" x="16" y="15" />
    <rect height="58" rx="5" width="78" x="146" y="15" />
  </g>
);
const fillLines = <path d="M22 24h66M22 34h66M22 44h66M22 54h66M22 64h66" stroke={blue} strokeWidth="3" />;
const loops = (start: number, step: number, count: number, radius: number) => (
  <g stroke={blue}>
    {Array.from({ length: count }, (_, index) => start + step * index).map((x) => (
      <circle cx={x} cy="44" key={x} r={radius} />
    ))}
  </g>
);
const pause = (
  <g stroke={amber}>
    <circle fill="#fff4e8" r="10" />
    <path d="M-3-4v8M3-4v8" strokeWidth="3" />
  </g>
);
const profile = <path d="M18 72V45Q18 14 55 14T92 45V72Z" fill={paper} stroke={muted} />;

const promark = {
  adaptiveDwell: {
    diagram: (
      <>
        <path d="M195 10v68" stroke={muted} strokeDasharray="3 4" />
        <g strokeWidth="7">
          <path d="M24 19h54M24 44h113M24 69h190" stroke={blue} />
          <path d="M88 19h103M147 44h44" stroke={amber} />
        </g>
        <g transform="translate(139 19)">{pause}</g>
        <g transform="translate(169 44)">{pause}</g>
      </>
    ),
    icon: <path d="M3 5h6M3 12h11M3 19h18M14 3v4m5-4v4M18 10v4m3-4v4" />,
  },
  adaptiveSpacing: {
    diagram: (
      <>
        {next}
        {profile}
        <g transform="translate(130)">{profile}</g>
        <path d="M29 22h52M20 37h70M19 52h72M19 67h72" stroke={blue} strokeWidth="2.5" />
        <path d="M149 52h72M149 67h72" stroke={blue} strokeWidth="2.5" />
        <path d="M167 17h36M158 23h54M153 30h64M149 39h72" stroke={teal} strokeWidth="2.5" />
      </>
    ),
    icon: <path d="M7 4h10M4 7h16M3 12h18M3 20h18" />,
  },
  bidirectional: {
    diagram: (
      <>
        {next}
        <path d="M92 20 18 44M92 44 18 68M222 20v24M148 44v24" stroke={muted} strokeDasharray="4 4" />
        <g strokeWidth="2.6">
          <path d="M18 20h74l-6-5m6 5-6 5M18 44h74l-6-5m6 5-6 5M18 68h74l-6-5m6 5-6 5" stroke={blue} />
          <path d="M148 20h74l-6-5m6 5-6 5M222 44h-74l6-5m-6 5 6 5M148 68h74l-6-5m6 5-6 5" stroke={teal} />
        </g>
      </>
    ),
    icon: <path d="M3 7h18l-4-4m4 4-4 4M21 17H3l4-4m-4 4 4 4" />,
  },
  crossHatch: {
    diagram: (
      <>
        {next}
        {fillSamples}
        {fillLines}
        <g transform="translate(130)">{fillLines}</g>
        <path
          d="M155 21v46M165 21v46M175 21v46M185 21v46M195 21v46M205 21v46M215 21v46"
          stroke={teal}
          strokeWidth="2.5"
        />
      </>
    ),
    icon: <path d="M8 3v18M16 3v18M3 8h18M3 16h18" />,
  },
  dwell: {
    diagram: (
      <>
        <path d="M173 20h22q12 0 12 12t-12 12h-22M67 44H45q-12 0-12 12t12 12h22" stroke={muted} />
        <path d="M67 20h106l-6-5m6 5-6 5M173 44H67l6-5m-6 5 6 5M67 68h106l-6-5m6 5-6 5" stroke={blue} strokeWidth="3" />
        <g transform="translate(207 32)">{pause}</g>
        <g transform="translate(33 56)">{pause}</g>
      </>
    ),
    icon: <path d="M3 5h18M3 12h9M3 19h9M16 10v11M21 10v11" />,
  },
  dwellTime: {
    diagram: (
      <>
        {next}
        {[55, 185].map((x) => (
          <g key={x} transform={`translate(${x} 44)`}>
            <circle fill="#fff" r="30" />
            <path d="M0-29v4M29 0h-4M0 29v-4M-29 0h4" />
            {pause}
          </g>
        ))}
        <path d="M55 24A20 20 0 0 1 75 44M185 24A20 20 0 1 1 165 44" stroke={amber} strokeWidth="6" />
      </>
    ),
    icon: (
      <>
        <circle cx="12" cy="14" r="8" />
        <path d="M12 10v4l3 2M9 2h6M12 2v4M18 8l2-2" />
      </>
    ),
  },
  fillAngle: {
    diagram: (
      <>
        {next}
        {fillSamples}
        {fillLines}
        <path
          d="M152 36l15-15M152 50l29-29M152 64l43-43M163 67l46-46M177 67l41-41M191 67l27-27M205 67l13-13"
          stroke={teal}
          strokeWidth="3"
        />
      </>
    ),
    icon: <path d="M21 20H3L19 4M14 20a11 11 0 0 0-3.22-7.78" />,
  },
  fillInterval: {
    diagram: (
      <>
        {next}
        {fillSamples}
        {fillLines}
        <path d="M152 24h66M152 44h66M152 64h66" stroke={blue} strokeWidth="3" />
        <path d="M49 24h12m-6 0v10m-6 0h12M179 24h12m-6 0v20m-6 0h12" stroke={amber} strokeWidth="3" />
      </>
    ),
    icon: <path d="M3 3h18M3 21h18M12 7v10m-3-7 3-3 3 3m-6 4 3 3 3-3" />,
  },
  interleave: {
    diagram: (
      <>
        {next}
        <path
          d="M19 18h70M19 31h70M19 44h70M19 57h70M19 70h70M151 18h70M151 31h70M151 44h70M151 57h70M151 70h70"
          stroke={muted}
          strokeWidth="3"
        />
        <path d="M19 18h70M19 31h70M19 44h70M151 18h70M151 70h70M151 44h70" stroke={blue} strokeWidth="3" />
        <path
          d="M89 18q15 6.5 0 13l3-6m-3 6 6 1M19 31Q4 37.5 19 44l-3-6m3 6-6 1M221 18q22 26 0 52l1-7m-1 7 7-1M151 70q-17-13 0-26l-1 7m1-7-7 1"
          stroke={teal}
          strokeWidth="2.4"
        />
      </>
    ),
    icon: <path d="M3 4h10M3 12h10M3 20h10M16 4q10 8 0 16l1-5m-1 5 5-1" />,
  },
  minSpacing: {
    diagram: (
      <>
        <path d="M48 17h116M48 29h116M48 41h116M48 71h116" stroke={blue} strokeWidth="3" />
        <path d="M43 17H29v12h14" stroke={amber} strokeWidth="3" />
        <path d="M170 41h19v30h-19" stroke={teal} strokeWidth="3" />
        <path d="M202 48v16m-4-12 4-4 4 4m-8 8 4 4 4-4" stroke={teal} />
      </>
    ),
    icon: <path d="M3 10h18M3 14h18M12 2v5l-3-3m3 3 3-3M12 22v-5l-3 3m3-3 3 3" />,
  },
  uvFrequency: {
    diagram: (
      <>
        {next}
        <path d="M14 45h82M144 45h82" stroke={muted} />
        <path
          d="M17 45h10V17h6v28h19V17h6v28h19V17h6v28h10M147 45h7V17h4v28h9V17h4v28h9V17h4v28h9V17h4v28h9V17h4v28h9V17h4v28"
          stroke={blue}
          strokeWidth="2.5"
        />
        <path d="M20 65h70M150 65h70" stroke={paper} strokeWidth="9" />
        <path d="M20 65h70M150 65h28" stroke={teal} strokeWidth="9" />
      </>
    ),
    icon: <path d="M2 18h3V6h4v12h6V6h4v12h3" />,
  },
  wobble: {
    diagram: (
      <>
        {next}
        <path d="M15 44h80" stroke={blue} strokeWidth="3" />
        <path d="M145 44h80" stroke={muted} strokeDasharray="4 4" />
        {loops(155, 10, 7, 14)}
      </>
    ),
    icon: (
      <>
        <circle cx="8" cy="12" r="6" />
        <circle cx="16" cy="12" r="6" />
      </>
    ),
  },
  wobbleDiameter: {
    diagram: (
      <>
        {next}
        {loops(30, 16, 4, 10)}
        {loops(153, 16, 4, 21)}
        <path d="M93 34h6m-3 0v20m-3 0h6M225 23h6m-3 0v42m-3 0h6" stroke={amber} strokeWidth="2.5" />
      </>
    ),
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M6 12h12m-3-3 3 3-3 3m-6-6-3 3 3 3" />
      </>
    ),
  },
  wobbleStep: {
    diagram: (
      <>
        {next}
        {loops(25, 10, 7, 13)}
        {loops(155, 20, 4, 13)}
        <path d="M45 44V19M55 44V19M175 44V19M195 44V19" stroke={muted} strokeDasharray="3 4" />
        <path d="M45 15v8m0-4h10m0-4v8M175 15v8m0-4h20m0-4v8" stroke={amber} strokeWidth="2.5" />
      </>
    ),
    icon: <path d="M3 5v14M21 5v14M6 12h12m-3-3 3 3-3 3m-6-6-3 3 3 3" />,
  },
};

export default promark;

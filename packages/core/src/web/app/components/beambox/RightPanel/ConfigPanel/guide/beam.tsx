import React from 'react';

const blue = '#1476df';
const teal = '#008479';
const amber = '#df792f';
const muted = '#a5b6c9';
const paper = '#dfebf7';
const next = <path d="M108 44h24m-7-7 7 7-7 7" />;
const stripes = (
  <path d="M0 36 18 18M0 54 36 18M0 72 54 18M18 72 72 18M36 72 72 36M54 72 72 54" stroke={blue} strokeWidth="4" />
);
const swatch = <rect fill={paper} height="58" rx="6" stroke={muted} width="76" x="-2" y="16" />;
const head = (
  <g fill={paper}>
    <path d="M-14 0H14V16L6 24H-6L-14 16Z" />
    <path d="M-14 16H14M-7 6H7M-7 10H7" />
  </g>
);

const beam = {
  backlash: {
    diagram: (
      <>
        {next}
        <path d="M20 13V75M82 13V75M152 13V75M214 13V75" stroke={muted} strokeDasharray="3 4" />
        <g strokeWidth="4">
          <path d="M20 20h62M20 44h62M20 68h62M152 20h62M152 44h62M152 68h62" stroke={blue} />
          <path d="M32 32h62M32 56h62" stroke={amber} />
          <path d="M152 32h62M152 56h62" stroke={teal} />
        </g>
      </>
    ),
    icon: <path d="M6 3v18M3 6h14l-2-2m2 2-2 2M21 12H10l2-2m-2 2 2 2M3 18h14l-2-2m2 2-2 2" />,
  },
  commonLine: {
    diagram: (
      <>
        {next}
        <path d="M52 18H17V70H52M60 18H95V70H60M148 18H222V70H148Z" fill={paper} />
        <path d="M52 18V70M60 18V70" stroke={amber} strokeWidth="3" />
        <path d="M185 18V70" stroke={blue} strokeWidth="3" />
        <path d="M166 44h12l-5-5m5 5-5 5M204 44h-12l5-5m-5 5 5 5" stroke={teal} />
      </>
    ),
    icon: <path d="M2 5H22V19H2ZM12 3V21M5 12H9L7 10M9 12L7 14M19 12H15L17 10M15 12L17 14" />,
  },
  curveZ: {
    diagram: (
      <>
        <path d="M18 73Q120 -1 222 73V81H18Z" fill={paper} stroke={muted} />
        <path d="M18 73Q120 -1 222 73" stroke={blue} strokeWidth="3" />
        <g transform="translate(120 5)">{head}</g>
        <g opacity=".55" transform="translate(44 25)">
          {head}
        </g>
        <g opacity=".55" transform="translate(196 25)">
          {head}
        </g>
        <path d="M44 49V57M120 29V36M196 49V57" stroke={amber} />
        <path d="M80 40V12m-6 6 6-6 6 6M160 12V40m-6-6 6 6 6-6" stroke={teal} strokeWidth="2.5" />
      </>
    ),
    icon: <path d="M2 20Q12 8 22 20M12 12V3M8 7l4-4 4 4" />,
  },
  diode: {
    diagram: (
      <>
        <rect fill={paper} height="14" rx="3" width="160" x="40" y="63" />
        <rect height="9" rx="2" width="120" x="60" y="8" />
        <g opacity=".5" transform="translate(84 17)">
          {head}
        </g>
        <g stroke={blue} transform="translate(156 17)">
          {head}
        </g>
        <path d="M156 41V63m-10-5-4-5m24 5 4-5M145 63h22" stroke={blue} strokeWidth="3" />
        <path d="M110 32h20m-6-6 6 6-6 6" />
      </>
    ),
    icon: <path d="M6 3H18V10L15 13H9L6 10ZM6 9H18M12 13V21M6 16l2 2m10-2-2 2M4 21H20" />,
  },
  highQuality: {
    diagram: (
      <>
        {next}
        <path d="M25 69V48H30V38H38V30H51V24H65V20H87V39H83V49H76V57H65V63H49V69Z" fill={paper} />
        <path d="M25 69 49 48H56L69 35H74L87 20" />
        <g stroke={teal}>
          <path d="M155 69Q150 23 217 20Q214 72 155 69Z" fill="#d7f1ee" />
          <path d="M150 74 217 20M168 59 169 43M168 59 185 60M183 47 184 33M183 47 201 46" />
        </g>
      </>
    ),
    icon: (
      <>
        <circle cx="10" cy="10" r="7" />
        <path d="m15 15 6 6M6 10Q10 10 10 6Q10 10 14 10Q10 10 10 14Q10 10 6 10Z" />
      </>
    ),
  },
  intensity: {
    diagram: (
      <>
        {next}
        <g transform="translate(20)">
          {swatch}
          <g opacity=".28">{stripes}</g>
        </g>
        <g transform="translate(148)">
          {swatch}
          {stripes}
        </g>
      </>
    ),
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" />
      </>
    ),
  },
  kerf: {
    diagram: (
      <>
        <path
          d="M48 16H192V72H48Z M98 44a22 22 0 1 0 44 0a22 22 0 1 0-44 0"
          fill={paper}
          fillRule="evenodd"
          stroke={muted}
          strokeDasharray="4 4"
        />
        <rect height="70" stroke={blue} width="158" x="41" y="9" />
        <circle cx="120" cy="44" r="15" stroke={blue} />
        <path
          d="M62 44H24m6-6-6 6 6 6M178 44h38m-6-6 6 6-6 6M82 44h30m-6-6 6 6-6 6M158 44h-30m6-6-6 6 6 6"
          stroke={teal}
          strokeWidth="2.5"
        />
      </>
    ),
    icon: <path d="M9 3V21M15 3V21M2 12H7L4 9M7 12 4 15M22 12H17L20 9M17 12 20 15" />,
  },
  laserFrequency: {
    diagram: (
      <>
        {next}
        <path d="M16 67H96M144 67H224" stroke={muted} />
        <path d="M16 61V25H36V61H56V25H76V61H96" stroke={teal} strokeWidth="3" />
        <path d="M144 61V25H154V61H164V25H174V61H184V25H194V61H204V25H214V61H224" stroke={blue} strokeWidth="3" />
      </>
    ),
    icon: <path d="M2 18H4V6H9V18H14V6H19V18H22" />,
  },
  minPower: {
    diagram: (
      <>
        <path d="M22 12V73H220" stroke={muted} />
        <path d="M22 18H220M22 52H220" stroke={teal} strokeDasharray="3 5" />
        {Array.from({ length: 10 }, (_, i) => (
          <rect
            fill={blue}
            fillOpacity={0.2 + 0.08 * i}
            height={21 + 3.8 * i}
            key={i}
            stroke="none"
            width="14"
            x={32 + 18 * i}
            y={52 - 3.8 * i}
          />
        ))}
        <path d="M29 52H48L208 18" stroke={blue} strokeWidth="2.5" />
        <path d="M12 66V38m-4 4 4-4 4 4M8 62l4 4 4-4" stroke={amber} />
      </>
    ),
    icon: <path d="M3 20H21M3 14H21M6 14V11M12 14V7M18 14V3" />,
  },
  oneWay: {
    diagram: (
      <>
        <path
          d="M198 19Q221 19 202 27L38 36Q19 44 42 44M198 44Q221 44 202 52L38 61Q19 69 42 69"
          stroke={muted}
          strokeDasharray="5 5"
        />
        {[19, 44, 69].map((y) => (
          <path d={`M42 ${y}H198l-7-7m7 7-7 7`} key={y} stroke={blue} strokeWidth="3" />
        ))}
      </>
    ),
    icon: <path d="M3 6H19M3 12H21L17 8M21 12 17 16M3 18H19" />,
  },
  overscan: {
    diagram: (
      <>
        <rect fill={paper} height="60" rx="3" stroke={muted} width="116" x="62" y="14" />
        <path
          d="M62 26H32a9 9 0 0 0 0 18H62M178 44H208a9 9 0 0 1 0 18H178M178 26H217M62 62H23"
          stroke={amber}
          strokeDasharray="4 4"
        />
        <path
          d="M62 26H178M62 44H178M62 62H178M113 21l6 5-6 5M119 39l-6 5 6 5M113 57l6 5-6 5"
          stroke={blue}
          strokeWidth="2.5"
        />
        <path d="M23 11V19M23 15H62M62 11V19M178 69V77M178 73H217M217 69V77" stroke={teal} />
      </>
    ),
    icon: <path d="M7 4V20M17 4V20M7 12H17M7 8H5a4 4 0 0 0 0 8H7M17 8H19a4 4 0 0 1 0 8H17" />,
  },
  scoreOnly: {
    diagram: (
      <>
        <path d="M31 48 79 15H209V40L161 73H31Z" fill={paper} />
        <path d="M31 48H161L209 15H79Z" fill="white" />
        <path d="M161 48V73" />
        <path d="M82 40 107 23H160L135 40Z" stroke={blue} strokeWidth="3" />
        <path d="M94 61H141" stroke={muted} />
      </>
    ),
    icon: <path d="M2 11 9 6H22V13L15 18H2ZM2 11H15L22 6M15 11V18M9 9H14" />,
  },
  stripeAngle: {
    diagram: (
      <>
        <path d="M104 50a17 17 0 0 1 31-14m-1-8 1 8-8-1" stroke={teal} />
        <g transform="translate(20)">
          {swatch}
          <path d="M3 27H69M3 39H69M3 51H69M3 63H69" stroke={blue} strokeWidth="4" />
        </g>
        <g transform="translate(148)">
          {swatch}
          {stripes}
        </g>
      </>
    ),
    icon: <path d="M21 19H3L18 4M13 19Q13 15 10 12" />,
  },
  stripeSpacing: {
    diagram: (
      <>
        {next}
        <path
          d="M20 29V71M32 29V71M44 29V71M56 29V71M68 29V71M80 29V71M92 29V71M148 29V71M172 29V71M196 29V71M220 29V71"
          stroke={blue}
          strokeWidth="4"
        />
        <path d="M44 14V22M44 18H56M56 14V22M172 14V22M172 18H196M196 14V22" stroke={teal} />
      </>
    ),
    icon: <path d="M3 4V20M21 4V20M6 12H18M9 9l-3 3 3 3M15 9l3 3-3 3" />,
  },
  texture: {
    diagram: (
      <>
        <g transform="translate(20)">
          {swatch}
          <path
            d="M9 25h.1M22 31h.1M45 28h.1M33 24h.1M57 36h.1M65 27h.1M7 41h.1M33 39h.1M43 45h.1M17 50h.1M28 58h.1M7 65h.1M57 60h.1M43 65h.1M65 49h.1M22 65h.1M36 51h.1M51 48h.1M17 40h.1M66 66h.1"
            stroke={teal}
            strokeWidth="5"
          />
        </g>
        <path d="M125 31 115 57" stroke={muted} />
        <g transform="translate(148)">
          {swatch}
          {stripes}
        </g>
      </>
    ),
    icon: <path d="M3 4H21V20H3ZM3 12 11 4M3 20 19 4M11 20 21 10" />,
  },
};

export default beam;

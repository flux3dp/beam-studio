import React from 'react';

const blue = '#1476df';
const teal = '#008479';
const amber = '#df792f';
const muted = '#a5b6c9';
const paper = '#dfebf7';
const next = <path d="M108 44h24m-7-7 7 7-7 7" />;
const dots = { strokeDasharray: '0.1 7', strokeWidth: 3.6 };
const shell = <rect height="60" rx="22" stroke={blue} width="80" x="-40" y="14" {...dots} />;
const plane = <path d="M14 66 38 22H98L74 66Z" fill={paper} />;

const inner = {
  capInterval: {
    diagram: (
      <>
        {next}
        {plane}
        <g transform="translate(128)">{plane}</g>
        <path d="M35 28H95M31 36H90M26 44H86M22 52H81M18 60H77M159 36H218M150 52H209" stroke={blue} strokeWidth="2.5" />
        <path d="M181 36V52M176 36H186M176 52H186" stroke={amber} strokeWidth="2.5" />
      </>
    ),
    icon: <path d="M2 18 8 6H22L16 18ZM6 10H20M4 14H18" />,
  },
  dottingTime: {
    diagram: (
      <>
        <circle cx="68" cy="43" fill="white" r="27" />
        <path d="M68 16A27 27 0 0 1 95 43L68 43Z" fill={paper} stroke={blue} />
        <path d="M68 10V16M61 10H75M89 22l5-5" />
        <path d="M132 57H222" stroke={muted} />
        {[144, 176, 208].map((x) => (
          <circle cx={x} cy="57" fill={blue} key={x} r="5" stroke="none" />
        ))}
        <path d="M176 46V18m-7 21 7 7 7-7" stroke={amber} strokeWidth="3" />
        <path d="M100 43H120L114 37M120 43 114 49" />
      </>
    ),
    icon: (
      <>
        <circle cx="12" cy="14" r="8" />
        <circle cx="12" cy="14" fill="currentColor" r="1.6" />
        <path d="M12 14V9M12 2V6M9 2H15M18 8 20 6" />
      </>
    ),
  },
  engravingMode: {
    diagram: (
      <>
        <path d="M125 31 115 57" stroke={muted} />
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <ellipse cx="55" cy={20 + 12 * i} rx={19 + 4 * i} ry="8" stroke={blue} {...dots} />
            <ellipse cx="185" cy={20 + 12 * i} rx={19 + 4 * i} ry="8" stroke={teal} />
          </g>
        ))}
      </>
    ),
    icon: (
      <>
        <path d="M3 8Q12 1 21 8" strokeDasharray=".1 4" strokeWidth="3" />
        <path d="M3 17Q12 10 21 17" />
      </>
    ),
  },
  fillCaps: {
    diagram: (
      <>
        <path d="M39 70V49L65 30H107V24L133 5H201V51L175 70Z" fill={paper} />
        <path d="M39 49H107V24H175V70M175 24L201 5M107 49 107 30H65" stroke={muted} />
        <path d="M39 49H107V30H65ZM107 24H175L201 5H133Z" fill="#c3e7e3" stroke={teal} />
        <path d="M62 34H104M55 39H104M48 44H104M130 9H193M123 14H186M116 19H179" stroke={blue} />
        <path d="M107 24V49M175 24V70" />
      </>
    ),
    icon: <path d="M2 20V12H10V4H22V20ZM3 15H8M12 7H20M12 10H20" />,
  },
  frequency: {
    diagram: (
      <>
        {next}
        <path d="M16 54H96M144 54H224" stroke={muted} />
        <path d="M16 54H97" stroke={teal} strokeDasharray=".1 19.9" strokeWidth="7" />
        <path d="M144 54H225" stroke={blue} strokeDasharray=".1 9.9" strokeWidth="7" />
        <path d="M16 34H96l-5-5m5 5-5 5M144 34H224l-5-5m5 5-5 5" />
      </>
    ),
    icon: <path d="M2 17H5L7 6 9 17H14L16 6 18 17H22" />,
  },
  layerSpacing: {
    diagram: (
      <>
        {[15, 34, 53, 72].map((y) => (
          <ellipse cx="104" cy={y} fill={paper} key={y} rx="57" ry="8" stroke={blue} />
        ))}
        <path d="M169 15H193M169 34H193M169 53H193M169 72H193" stroke={muted} />
        <path d="M184 15V34M180 19 184 15 188 19M180 30 184 34 188 30" stroke={teal} strokeWidth="2.5" />
      </>
    ),
    icon: <path d="M2 7 12 3 22 7 12 11ZM2 12l10 4 10-4M2 17l10 4 10-4" />,
  },
  pointSpacing: {
    diagram: (
      <>
        {next}
        {[25, 44, 63].map((y) => (
          <g key={y}>
            <path d={`M20 ${y}h73`} stroke={teal} strokeDasharray=".1 23.9" strokeWidth="6" />
            <path d={`M148 ${y}h73`} stroke={blue} strokeDasharray=".1 11.9" strokeWidth="6" />
          </g>
        ))}
      </>
    ),
    icon: (
      <>
        <circle cx="4" cy="15" r="2" />
        <circle cx="20" cy="15" r="2" />
        <path d="M4 6V10M4 8H20M20 6V10" />
      </>
    ),
  },
  pulseWidth: {
    diagram: (
      <>
        {next}
        <path d="M16 65H32V28H44V65H69V28H81V65H96" stroke={teal} strokeWidth="3" />
        <path d="M144 65H151V28H178V65H188V28H215V65H224" stroke={blue} strokeWidth="3" />
        <path d="M32 12V20M32 16H44M44 12V20M151 12V20M151 16H178M178 12V20" stroke={amber} />
      </>
    ),
    icon: <path d="M2 19H6V10H18V19H22M6 3V7M6 5H18M18 3V7" />,
  },
  shellSpacing: {
    diagram: (
      <>
        <g stroke={blue} {...dots}>
          <path d="M20 66Q120 -38 220 66" />
          <path d="M20 83Q120 -21 220 83" />
          <path d="M45 78Q120 18 195 78" />
        </g>
        <path d="M119 14V31M113 14H125M113 31H125" stroke={amber} strokeWidth="2.5" />
      </>
    ),
    icon: (
      <>
        <path d="M2 12Q12 0 22 12M2 19Q12 7 22 19" strokeDasharray=".1 4" strokeWidth="2.5" />
        <path d="M12 6V13" />
      </>
    ),
  },
  solid: {
    diagram: (
      <>
        {next}
        <g transform="translate(56)">{shell}</g>
        <g transform="translate(184)">
          {shell}
          <g stroke={teal} {...dots}>
            <rect height="44" rx="14" width="64" x="-32" y="22" />
            <rect height="28" rx="8" width="48" x="-24" y="30" />
          </g>
        </g>
      </>
    ),
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" strokeDasharray=".1 3.8" strokeWidth="2.4" />
      </>
    ),
  },
};

export default inner;

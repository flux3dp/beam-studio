import { face, Fault, gold, gray, ink, pale, red, type Scenes, yellow } from './parts';

const Gauge = () => (
  <g transform="translate(72 91)">
    <ellipse cy="5" fill={gray} rx="33" ry="6" />
    <path d="M-29 3V0a29 29 0 0 1 58 0v3q0 4-4 4h-50q-4 0-4-4Z" fill={ink} stroke={pale} strokeWidth="3" />
    <path d="M-17-17l4 4M0-23v6M17-17l-4 4" stroke="white" strokeLinecap="round" strokeWidth="2.6" />
    <g data-motion="tick">
      <circle fill="none" r="24" />
      <path d="M-21-4q-3-1-2-3t3-1L1-4v8Z" fill={red} />
    </g>
    <circle fill="white" r="5" />
  </g>
);

const Water = () => (
  <g data-motion="drop">
    <path d="M52 10Q54 7 56 10C64 23 79 43 79 57a25 25 0 0 1-50 0C29 43 44 23 52 10Z" fill="#79D4EA" stroke="white" />
    <path d="M46 36C42 41 36 51 36 55s6 6 8 1l6-17q1-7-4-3" fill="white" />
  </g>
);

const Flow = () => (
  <>
    <ellipse cx="54" cy="72" fill="none" rx="44" ry="19" stroke={gold} strokeWidth="7" />
    <path d="M30 82L43 92L30 101Z" fill={gold} />
    <Water />
    <Gauge />
  </>
);

const Grid = ({ limit = false }: { limit?: boolean }) => (
  <>
    <g transform="translate(26 21) matrix(1 .15 -.4 1 0 0)">
      <rect fill={gold} height="51" rx="5" width="81" y="6" />
      <rect fill={pale} height="51" rx="5" stroke={gray} strokeWidth="1.4" width="81" />
      <path
        d="M0 8.5h81M0 17h81M0 25.5h81M0 34h81M0 42.5h81M11 0v51M22 0v51M33 0v51M44 0v51M55 0v51M66 0v51M77 0v51"
        stroke={gray}
        strokeWidth=".85"
      />
      {limit ? (
        <>
          <path d="M67 0v51" stroke={red} strokeDasharray="5 2" strokeWidth="3" />
          <path d="M11 40V13h66" data-motion="flow" fill="none" stroke={ink} strokeDasharray="2 4" strokeWidth="2.5" />
        </>
      ) : (
        <>
          <rect
            fill="white"
            height="16"
            rx="4"
            stroke={ink}
            strokeDasharray="3 2"
            strokeWidth="1.6"
            width="17"
            x="4"
            y="5"
          />
          <path
            d="M24 15L60 32"
            data-motion="flow"
            stroke={ink}
            strokeDasharray=".1 5"
            strokeLinecap="round"
            strokeWidth="2.6"
          />
        </>
      )}
    </g>
    <g transform={limit ? 'translate(77 41)' : 'translate(79 65)'}>
      <g data-motion="shake">
        <path d="M-10-3L9-6V2L6 10Q5 12 2 12L-9 10Q-11 10-11 7Z" fill={ink} />
        <g transform="matrix(1 .15 -.4 1 0 -3)">
          <rect fill={face} height="14" rx="3" width="18" x="-9" y="-7" />
          <ellipse fill={yellow} rx="3.6" ry="3" />
        </g>
      </g>
    </g>
    {limit ? <Fault x={89} y={68} /> : <Fault r={8.5} x={57} y={50} />}
  </>
);

const Cover = ({ part }: { part: 'back' | 'bottom' | 'drawer' | 'lid' }) => (
  <g
    transform={
      part === 'lid'
        ? 'translate(9 43)'
        : part === 'bottom'
          ? 'translate(12 13)'
          : part === 'back'
            ? 'translate(14 45)'
            : 'translate(4 22)'
    }
  >
    <path
      d="M-4 36L54 13L89 30L28 55Q24 57 20 55Z"
      fill={gray}
      transform={part === 'bottom' ? 'translate(0 31)' : 'translate(0 5)'}
    />
    {part === 'back' && (
      <g transform="matrix(1 -.39 0 1 0 -10)">
        <g data-motion="shake">
          <rect fill="#FFE8A8" height="34" rx="5" width="63" x="-3" y="-3" />
          <rect fill={yellow} height="34" rx="5" width="63" />
          <path d="M15 9H43M15 17H43M15 25H43" stroke={ink} strokeLinecap="round" strokeWidth="3.4" />
          <circle cx="6" cy="17" fill={ink} r="2.4" />
          <circle cx="52" cy="17" fill={ink} r="2.4" />
        </g>
      </g>
    )}
    <path d="M0 24L84 11L86 14V28Q86 33 81 35L32 54Q27 56 22 54L4 44Q0 42 0 38Z" fill={ink} />
    <path d="M0 24V39Q0 42 4 44L22 54V29Z" fill="#222A30" />
    <g transform="matrix(1 -.39 .92 .5 -3 22)">
      <rect fill={face} height="30" rx="5" width="63" />
      {part === 'lid' && <rect fill={ink} height="22" rx="3" width="53" x="5" y="4" />}
    </g>
    {
      <path
        d={part === 'drawer' ? 'M39 38L73 25' : 'M39 41L73 28'}
        stroke={yellow}
        strokeLinecap="round"
        strokeWidth="6"
      />
    }
    {part === 'lid' && (
      <g data-motion="rise">
        <path d="M1 23L12-6Q13-10 18-12L65-30Q73-33 74-26L64-1Z" fill={gray} stroke={pale} strokeWidth="2" />
        <path d="M4 22L15-6Q16-8 19-9L69-28L59 1Z" fill={pale} />
        <path d="M12 19L41-18L52-22L24 14Z" fill="white" />
        <path d="M1 23L62-1" stroke={gold} strokeLinecap="round" strokeWidth="3" />
      </g>
    )}
    {part === 'bottom' && (
      <g data-motion="pulse">
        <path d="M1 56L26 69L85 46V57Q85 59 81 61L31 81Q27 83 22 81L5 72Q1 70 1 67Z" fill={ink} />
        <path d="M1 56L26 69L85 46V52L26 75L1 62Z" fill={face} />
        <path d="M5 56L26 67L81 46" fill="none" stroke={yellow} strokeLinejoin="round" strokeWidth="3" />
        <Fault x={68} y={65} />
      </g>
    )}
    {part === 'drawer' && (
      <g data-motion="drop">
        <path d="M38 57L74 43L104 59L69 74Z" fill={gray} />
        <path d="M38 44L74 30L104 46V55L69 69L38 53Z" fill={gold} />
        <path d="M38 44L74 30L104 46L69 60Z" fill={yellow} />
        <path d="M45 45L74 34L96 46L69 56Z" fill={gold} />
        <path d="M53 49L81 38L96 46L69 56Z" fill="#FFE8A8" />
        <path d="M69 60L104 46V55L69 69Z" fill={yellow} />
        <Fault r={11} x={54} y={65} />
      </g>
    )}
    {part === 'back' && <Fault r={10} x={64} y={-13} />}
  </g>
);

const Head = ({ laser = false }: { laser?: boolean }) => (
  <>
    <path d="M7 35L77 20V39Q77 42 75 45L64 59Q62 61 59 61H13Q7 61 7 55Z" fill={ink} />
    <path d="M7 35Q7 33 10 30L21 17Q23 15 27 15H71Q81 15 75 23L65 35Q63 38 58 38H13Q7 38 7 35Z" fill={face} />
    <rect fill={yellow} height="5" rx="2.5" width="32" x="20" y="46" />
    {laser ? (
      <path d="M21 60H42L38 71H25Z" fill={ink} />
    ) : (
      <>
        <path d="M20 60H38L32 77Q29 82 26 77Z" fill={ink} />
        <circle cx="50" cy="62" fill={ink} r="6" />
        <circle cx="50" cy="62" fill="white" r="2" />
      </>
    )}
  </>
);

const Ink = () => (
  <g transform="matrix(1 0 -.24 1 42 26)">
    {['#79D4EA', '#ED73A5', yellow].map((fill, i) => (
      <path d="M0-8L5 0a5 5 0 1 1-10 0Z" fill={fill} key={fill} transform={`translate(${(i - 1) * 13} 0)`} />
    ))}
  </g>
);

const Cap = ({ attached = false }: { attached?: boolean }) => (
  <>
    <ellipse cx="31" cy="88" fill={gray} rx="22" ry="5" />
    <Head />
    <Ink />
    <g transform={attached ? 'translate(29 78)' : 'translate(73 78) rotate(14)'}>
      <g data-motion={attached ? 'pulse' : 'shake'}>
        <rect fill={gold} height="12" rx="4" width="34" x="-17" y="-3" />
        <rect fill={yellow} height="12" rx="5" width="40" x="-20" y="-8" />
        <rect fill={ink} height="6" rx="3" width="30" x="-15" y="-5" />
      </g>
      <Fault r={10} x={18} y={5} />
    </g>
  </>
);

const Vertical = ({ head = false }: { head?: boolean }) => (
  <>
    <path d="M6 84L23 61L106 72L88 100Z" fill={gold} stroke={gold} strokeLinejoin="round" strokeWidth="5" />
    <path d="M6 79L23 56L106 67L88 95Z" fill={pale} stroke={gray} strokeLinejoin="round" strokeWidth="2" />
    <path d="M14 68L97 80M42 59L25 83M63 62L46 86M85 65L68 89" stroke={gray} />
    <path
      d="M43 21L56 10L69 21V32H43Z"
      fill="white"
      stroke={ink}
      strokeDasharray="4 3"
      strokeLinejoin="round"
      strokeWidth="2.6"
    />
    <path d="M56 37V67" data-motion="flow" stroke={ink} strokeDasharray=".3 5" strokeLinecap="round" strokeWidth="3" />
    <g data-motion="shake">
      {head ? (
        <g transform="translate(31 51) scale(.59)">
          <Head />
        </g>
      ) : (
        <>
          <rect fill={ink} height="17" rx="5" width="26" x="43" y="69" />
          <rect fill={face} height="16" rx="5" width="26" x="43" y="64" />
          <ellipse cx="56" cy="72" fill={yellow} rx="6" ry="4" />
        </>
      )}
    </g>
    <Fault r={9} x={56} y={48} />
  </>
);

const Thermometer = () => (
  <g transform="translate(86 81)">
    <ellipse cy="16" fill={gray} rx="21" ry="5" />
    <path d="M-9-13V-50a9 9 0 0 1 18 0v37a16 16 0 1 1-18 0Z" fill="white" stroke={ink} strokeWidth="5" />
    <g data-motion="pulse" fill={red}>
      <circle r="10" />
      <rect height="46" rx="3.5" width="7" x="-3.5" y="-44" />
    </g>
  </g>
);

const ModuleAlert = ({ hot = false, laser = false }: { hot?: boolean; laser?: boolean }) => (
  <>
    <ellipse cx="31" cy="93" fill={gray} rx="26" ry="6" />
    <Head laser={laser} />
    {laser ? (
      <g fill={hot ? red : gold}>
        <path d="M25 71H38L53 92H10Z" opacity=".45" />
        <ellipse cx="31.5" cy="92" rx="21.5" ry="5" />
      </g>
    ) : (
      <Ink />
    )}
    {hot ? (
      <Thermometer />
    ) : (
      <g data-motion="pop">
        <circle cx="84" cy="79" fill={gold} r="21" />
        <circle cx="84" cy="75" fill={yellow} r="21" />
        <Fault r={10} x={64} y={92} />
        {laser ? (
          <path d="M89 59L72 77H82L78 91L95 72H85Z" fill={ink} />
        ) : (
          <path d="M84 63V74M77 68a10 10 0 1 0 14 0" fill="none" stroke={ink} strokeLinecap="round" strokeWidth="4" />
        )}
      </g>
    )}
  </>
);

const Wind = () => (
  <>
    <g transform="translate(7 0) scale(.84)">
      <Head laser />
    </g>
    <g data-motion="scan" fill="none" stroke={gold} strokeLinecap="round" strokeWidth="4.8">
      <path d="M9 77C15 72 32 82 29 72Q27 67 23 71M10 88C21 78 42 96 38 67M24 97Q47 97 44 78" />
    </g>
  </>
);

const Layers = () => (
  <>
    <Wind />
    <g transform="translate(32 26) scale(.72)">
      <path d="M32 86L71 69L102 83L62 103Z" fill={gray} />
      {[28, 14, 0].map((offset) => (
        <g key={offset} transform={`translate(0 ${offset})`}>
          <path d="M34 53L102 46V52L63 72Q60 74 56 72L34 62Z" fill={offset === 14 ? ink : gold} />
          <path
            d="M36 52L75 35L100 46L60 66Z"
            fill={offset === 14 ? face : yellow}
            stroke={offset === 14 ? face : yellow}
            strokeLinejoin="round"
            strokeWidth="4"
          />
        </g>
      ))}
    </g>
    <g transform="translate(75 27)">
      <path d="M0 0H27M0 11H27" stroke={gray} strokeLinecap="round" strokeWidth="4" />
      <circle cx="6" data-motion="pulse" fill={red} r="4.3" />
      <circle cx="19" cy="11" fill={face} r="4.3" />
    </g>
  </>
);

const Filter = () => (
  <>
    <path d="M15 78L37 68L104 92L80 102Z" fill={gray} />
    <path d="M24 25L42 15Q45 13 49 15L94 32Q98 34 98 39V80L80 93Z" fill={face} />
    <g transform="matrix(1 .36 0 1 22 24)">
      <rect fill={ink} height="55" rx="5" width="60" />
      {[6, 16, 26, 36, 46].map((x) => (
        <g key={x}>
          <rect fill={gold} height="43" rx="3" width="10" x={x} y="6" />
          <rect fill={yellow} height="43" rx="3" width="6" x={x} y="6" />
        </g>
      ))}
    </g>
    <g data-motion="scan" fill={face}>
      <circle cx="10" cy="37" r="4" />
      <circle cx="16" cy="49" r="3" />
      <circle cx="8" cy="57" r="3" />
      <circle cx="15" cy="67" r="4" />
    </g>
    <Fault r={16} x={87} y={84} />
  </>
);

const Sensor = () => (
  <>
    <ellipse cx="50" cy="94" fill={gray} rx="39" ry="7" />
    <path d="M12 71L84 60V80L72 92H18Q12 92 12 86Z" fill={ink} />
    <path d="M12 71L27 57H81Q87 57 82 63L72 73H14Z" fill={face} />
    <rect fill={yellow} height="6" rx="3" width="35" x="22" y="79" />
    <g data-motion="pulse">
      <path d="M46 67C12 64 21 39 33 30Q33 36 38 38Q47 25 43 9C72 30 80 62 46 67Z" fill={gold} />
      <path d="M46 67Q28 61 47 38Q65 60 46 67Z" fill="#FFF5D8" />
      <path d="M78 33L86 25M81 42L95 40M80 51L91 56" stroke={red} strokeLinecap="round" strokeWidth="5" />
    </g>
  </>
);

const Board = () => (
  <>
    <g transform="translate(28 14) matrix(1 .2 -.34 1 0 0)">
      <rect fill={gold} height="60" rx="6" width="78" y="6" />
      <rect fill={pale} height="60" rx="6" stroke={gray} strokeWidth="1.5" width="78" />
      <path d="M0 15H78M0 30H78M0 45H78M13 0V60M26 0V60M39 0V60M52 0V60M65 0V60" stroke={gray} />
      <path
        d="M12 18H66M12 29H66M12 40H66M26 6V53M39 6V53M52 6V53"
        stroke={gold}
        strokeLinecap="round"
        strokeWidth="6"
      />
      <rect fill={ink} height="35" rx="5" width="42" x="18" y="14" />
      <rect fill={face} height="35" rx="5" width="42" x="18" y="9" />
      <path d="M29 21H49M29 27H42" stroke={gray} strokeLinecap="round" strokeWidth="2.5" />
    </g>
    <Fault r={15} x={85} y={79} />
  </>
);

const Rotary = () => (
  <>
    <path d="M9 72L103 65V77L76 99L9 84Z" fill={ink} stroke={ink} strokeLinejoin="round" strokeWidth="5" />
    <path d="M9 72L38 51L103 65L76 87Z" fill={face} stroke={face} strokeLinejoin="round" strokeWidth="5" />
    {[0, 1].map((i) => (
      <g key={i} transform={`translate(${39 - i * 16} ${57 + i * 13}) skewY(13)`}>
        <ellipse fill={ink} rx="8" ry="10" />
        <rect fill={gold} height="20" width="52" y="-10" />
        <rect fill={yellow} height="9" width="52" y="-10" />
        <ellipse cx="52" fill={ink} rx="8" ry="10" />
        <ellipse cx="53" fill={yellow} rx="3" ry="4" />
      </g>
    ))}
    <path
      d="M11 51V34H28M83 34H101V51"
      fill="none"
      stroke={face}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="4"
    />
    <Fault r={16} x={56} y={31} />
  </>
);

const SafetyKey = () => (
  <>
    <path d="M9 89L47 68L85 82L32 101Z" fill={gray} />
    <g transform="translate(75 35) rotate(47)">
      <path d="M-10 14H10V31L5 36L10 41L5 46L10 51L5 56L10 61V74L1 81L-10 75Z" fill={ink} />
      <path d="M-10 14H7V29L2 34L7 39L2 44L7 49L2 54L7 59V71L0 77L-10 71Z" fill={gray} />
      <path d="M-5 21V70" stroke="white" strokeWidth="3" />
      <circle fill={gold} r="24" />
      <circle cy="-4" fill={yellow} r="24" />
      <circle cy="-11" fill="white" r="8" stroke={gold} strokeWidth="3" />
    </g>
    <Fault r={15} x={82} y={74} />
  </>
);

const Lock = () => (
  <>
    <ellipse cx="56" cy="90" fill={gray} rx="49" ry="9" />
    <rect fill={ink} height="23" rx="8" width="92" x="10" y="69" />
    <path d="M12 68L20 58Q22 55 28 55H95Q104 55 101 62L95 71Q93 75 87 75H17Q8 75 12 68Z" fill={face} />
    <ellipse cx="25" cy="65" fill="white" rx="4" ry="3" />
    <ellipse cx="86" cy="65" fill="white" rx="4" ry="3" />
    <g data-motion="pulse">
      <path d="M45 48L74 19a10 10 0 0 1 15 15L59 62Z" fill={gold} />
      <path d="M45 48L74 19Q85 9 91 23L59 55Z" fill={yellow} />
    </g>
    <path d="M42 68V55a11 11 0 0 1 22 0V68Z" fill={ink} />
    <circle cx="53" cy="55" fill={yellow} r="5" />
    <path d="M22 36L33 44M35 28L40 39M19 52L30 53" stroke={red} strokeLinecap="round" strokeWidth="4" />
  </>
);

export const machine: Scenes = {
  900: () => <Flow />,
  901: () => <Cover part="lid" />,
  902: () => (
    <>
      <ellipse cx="49" cy="83" fill={gray} rx="29" ry="5" />
      <g transform="translate(-9 0)">
        <Water />
      </g>
      <Thermometer />
    </>
  ),
  903: () => <Cover part="bottom" />,
  904: () => <Grid />,
  905: () => <Board />,
  910: (_, model) => <Vertical head={model === 'fbm2'} />,
  911: () => <Cover part="drawer" />,
  912: () => <Sensor />,
  913: () => (
    <>
      <Wind />
      <g transform="translate(16 7) scale(.86)">
        <Gauge />
      </g>
    </>
  ),
  914: () => <Rotary />,
  916: () => <Vertical />,
  920: () => <Cover part="back" />,
  924: () => <Cap />,
  925: () => <Cap attached />,
  927: () => <Lock />,
  929: () => <SafetyKey />,
  930: () => <ModuleAlert />,
  931: () => <ModuleAlert hot />,
  932: () => <ModuleAlert laser />,
  933: () => <ModuleAlert hot laser />,
  934: () => <Grid limit />,
  938: () => <Layers />,
  940: () => <Filter />,
};

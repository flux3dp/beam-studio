import type { Issue } from '@core/helpers/error/supportMessages';

import { face, Fault, gold, gray, ink, pale, red, type Scenes, yellow } from './parts';

const Grid = () => (
  <g>
    <rect fill={pale} height="40" rx="2" stroke={gray} width="72" />
    <path
      d="M9 0V40M18 0V40M27 0V40M36 0V40M45 0V40M54 0V40M63 0V40M0 8H72M0 16H72M0 24H72M0 32H72"
      stroke={gray}
      strokeWidth=".8"
    />
  </g>
);

const headShape =
  'M0 9L6 1Q7 0 10 0H40Q44 0 44 4V13Q44 15 42 17L37 23Q36 24 34 24H30V26A3.6 3.6 0 0 1 23 26V24H18L15 33Q13 36 11 33L8 24H3Q0 24 0 21Z';
const Head = () => (
  <g fill={ink}>
    <path d={headShape} />
    <path d="M0 9L6 1Q7 0 10 0H40Q43 0 43 2L37 10Q36 11 34 11H2Q0 11 0 9" fill={face} />
    <rect fill={yellow} height="3.5" rx="2" width="23" x="8" y="16" />
    <circle cx="26.5" cy="25.6" fill="white" r="1.5" />
  </g>
);

const Blank = () => (
  <g>
    <path d="M-14 0H14V3A14 7 0 0 1-14 3Z" fill={gold} />
    <ellipse fill={yellow} rx="14" ry="7" />
  </g>
);

const Preview = () => (
  <>
    <g transform="translate(22 52) skewX(-27) scale(.95 .85)">
      <Grid />
    </g>
    <g transform="translate(18 17)">
      <Head />
    </g>
    <g transform="translate(34 66) scale(1.16)">
      <Blank />
    </g>
    <path d="M48 89 104 39Q110 41 108 48L99 88Q98 96 92 96L54 98Q47 98 48 89" fill={gold} />
    <path d="M59 37 101 30Q108 30 106 39L95 90 50 94Q44 94 46 88Z" fill="white" />
    <g transform="matrix(.58 -.07 -.34 1.22 63 41)">
      <Grid />
    </g>
    <path
      d="M58 43 60 36 68 35M99 32 106 31V38M52 83 50 91 57 91"
      fill="none"
      stroke={ink}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3"
    />
    <g fill={yellow}>
      <path d="M64 55C73 37 98 39 96 60H80V55Z M62 60H80V65H94C86 82 58 83 62 60" />
      <path d="M64 55H80V60H62ZM80 60H96L94 65H80Z" fill="white" />
      <g data-motion="glitch" opacity="0">
        <path d="M64 55H80V60H62ZM80 60H96L94 65H80Z" />
      </g>
    </g>
    <Fault x={96} y={83} />
  </>
);

const Shadow = () => <ellipse cx="55" cy="87" fill={gray} opacity=".55" rx="45" ry="8" />;
const Sparks = () => (
  <g data-motion="pop" stroke={red} strokeLinecap="round" strokeWidth="4">
    <path d="M0 0v-7M8 3l5-6M-8 3l-5-6" />
  </g>
);

const Sheet = ({ upload = false }: { upload?: boolean }) => (
  <g transform={upload ? 'translate(17 13)' : 'translate(7 31) skewY(-21)'}>
    <path d="M8 0H40L57 18V57Q57 64 50 64H8Q0 64 0 56V8Q0 0 8 0" fill={ink} />
    <path d="M10 2H40L56 18V57Q56 64 49 64H10Q4 64 4 58V8Q4 2 10 2" fill={pale} />
    <path d="M39 0 57 18H44Q39 18 39 13Z" fill={yellow} />
    {upload ? (
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5">
        <path d="M15 43v7H44V43" stroke={ink} />
        <g data-motion="rise">
          <path d="M20 29 29 20 38 29M29 21V40" stroke={gold} />
        </g>
      </g>
    ) : (
      <>
        <path d="M10 33a14 14 0 1 1 28 0Z" fill={yellow} />
        <path d="M10 48H18V36H49V44H25V54H10Z" fill={ink} />
        <path d="M35 44H49V50H35Z" fill={red} />
      </>
    )}
  </g>
);

const Convert = ({ type }: { type: 'art' | 'missing' | 'text' }) => (
  <>
    <Shadow />
    {type === 'text' ? (
      <g transform="translate(6 34) skewY(-24)">
        <path d="M4 0H52V16H35V55H20V16H4Z" fill={ink} stroke={ink} strokeLinejoin="round" strokeWidth="6" />
        <path d="M1 0 5-4H52L55 2H7Z" fill={face} />
        <path d="M9 5H52V15H35V54H25V15H9Z" fill={yellow} stroke={yellow} strokeLinejoin="round" strokeWidth="3" />
      </g>
    ) : (
      <Sheet />
    )}
    {type === 'missing' ? (
      <>
        <g transform="translate(78 69)">
          <g data-motion="tick">
            <path
              d="M-5-24H5L7-19 11-17 17-20 23-12 19-7 20-4 25-2V7L19 9 17 13 19 18 11 24 6 20 3 21 1 26H-8L-9 20-14 18-19 20-24 12-20 7-21 3-26 1V-8L-20-10-18-14-20-18-12-23-7-19Z"
              fill="white"
              stroke={ink}
              strokeDasharray="4 2"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </g>
        </g>
        <Fault x={78} y={69} />
        <g transform="translate(94 36) rotate(30)">
          <Sparks />
        </g>
      </>
    ) : (
      <>
        <path d="M29 72Q41 90 67 84" fill="none" stroke="white" strokeWidth="8" />
        <path d="M29 72Q41 90 67 84" fill="none" stroke={gold} strokeLinecap="round" strokeWidth="4" />
        <g fill={yellow} stroke={ink} strokeWidth="3">
          <path d="M70 81C70 48 102 48 102 81" fill="none" />
          {[
            [70, 81],
            [86, 56],
            [102, 81],
          ].map(([x, y]) => (
            <rect height="9" key={x} rx="2" width="9" x={x - 4.5} y={y - 4.5} />
          ))}
        </g>
        <Fault x={51} y={83} />
      </>
    )}
  </>
);

const Target = () => (
  <g>
    <circle fill={ink} r="22" />
    <path d="M0 0H-22A22 22 0 0 1 0-22V22A22 22 0 0 0 22 0Z" fill={yellow} />
  </g>
);
const Card = () => (
  <g>
    <rect fill={gold} height="56" rx="7" width="57" y="5" />
    <rect fill={pale} height="56" rx="7" stroke={gray} width="57" />
    <g transform="translate(28 28) scale(.8)">
      <Target />
    </g>
  </g>
);

const Photos = () => (
  <>
    <Shadow />
    <g transform="translate(46 35) skewX(-12)">
      <Card />
    </g>
    <g data-motion="scan">
      <g transform="translate(20 15) skewX(-12)">
        <Card />
      </g>
    </g>
    <path
      d="M82 17H98V30M89 12 94 17 89 22M93 26 98 31 103 26"
      fill="none"
      stroke={red}
      strokeLinejoin="round"
      strokeWidth="3"
    />
  </>
);

const Save = () => (
  <>
    <Shadow />
    <g transform="translate(8 29) skewY(-15)">
      <rect fill={ink} height="59" rx="6" width="64" />
      <rect fill={pale} height="59" rx="6" stroke={gray} width="62" x="4" y="2" />
      <g transform="translate(35 32)">
        <Target />
      </g>
    </g>
    <g transform="translate(52 54) skewY(-15)">
      <path d="M0 4Q0 0 4 0H31L40 10V35Q40 40 35 40H4Q0 40 0 36Z" fill={ink} stroke="white" strokeWidth="2" />
      <path d="M9 1H28V14H9Z" fill="white" />
      <path d="M20 1H25V11H20Z" fill={ink} />
      <rect fill={yellow} height="15" rx="2" width="27" x="7" y="20" />
    </g>
    <g transform="translate(91 38) rotate(34)">
      <Sparks />
    </g>
    <Fault x={92} y={78} />
  </>
);

const Load = () => (
  <>
    <Shadow />
    <g transform="translate(39 53) skewY(-15) scale(1.45)">
      <circle fill={face} r="23" />
      <g transform="translate(4 2)">
        <Target />
      </g>
    </g>
    <circle cx="80" cy="70" fill="white" r="22" />
    <g transform="translate(80 70)">
      <g data-motion="spin" strokeLinecap="round" strokeWidth="4">
        {Array.from({ length: 10 }, (_, i) => (
          <path d="M0-17V-11" key={i} stroke={i === 1 ? red : gray} transform={`rotate(${36 * i})`} />
        ))}
      </g>
    </g>
    <Fault x={94} y={85} />
  </>
);

const MissingPhotos = () => (
  <>
    <Shadow />
    <rect fill={ink} height="51" rx="6" width="82" x="10" y="39" />
    <g data-motion="rise">
      {['translate(19 22) rotate(-11)', 'translate(56 20) rotate(11)'].map((transform) => (
        <g key={transform} transform={transform}>
          <rect fill="white" height="40" rx="4" stroke={ink} strokeDasharray="5 3" strokeWidth="2.3" width="37" />
          <circle cx="24" cy="10" fill={gray} r="4" />
          <path d="M5 30 14 12 20 23 24 19 32 30Z" fill={gray} />
        </g>
      ))}
    </g>
    <path d="M12 86 18 54Q19 48 24 48H43L51 56H98Q104 56 102 63L94 88Q93 93 87 93H18Q10 93 12 86" fill={gold} />
    <path d="M13 85 20 57Q21 51 26 51H42L50 59H98Q104 59 101 65L94 86Q93 90 87 90H18Q12 90 13 85" fill={yellow} />
    <g transform="translate(96 21) rotate(27)">
      <Sparks />
    </g>
  </>
);

const Camera = () => (
  <>
    <g transform="translate(18 13) scale(1.18)">
      <Head />
    </g>
    <g transform="translate(24 59) skewX(-24) scale(.84 .8)">
      <Grid />
    </g>
    <path
      d="M21 66V56H31M72 56H82V66M9 83V94H19M60 94H70V83"
      fill="none"
      stroke={ink}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3"
    />
    <g fill="none" strokeLinecap="round" transform="translate(78 76) rotate(-28)">
      <path d="M-8-6H-19a6 6 0 0 0 0 12H-8M8-6H19a6 6 0 0 1 0 12H8" stroke="white" strokeWidth="10" />
      <path d="M-8-6H-19a6 6 0 0 0 0 12H-8M8-6H19a6 6 0 0 1 0 12H8" stroke={ink} strokeWidth="5" />
      <g transform="translate(0 -12)">
        <Sparks />
      </g>
    </g>
  </>
);
const Device = ({ missing = false }: { missing?: boolean }) => (
  <g>
    <path
      d="M0 14Q0 11 4 9L23 0Q26-1 29 0L39 5Q42 6 42 10V23Q42 26 39 28L18 38Q15 39 12 38L2 33Q0 32 0 28Z"
      fill={missing ? 'white' : ink}
      stroke={missing ? ink : 'none'}
      strokeDasharray="4 3"
      strokeWidth="2"
    />
    {!missing && (
      <>
        <path d="M1 11 23 0Q26-1 29 0L40 6 17 18Q15 19 12 18Z" fill={face} />
        <path d="M24 18Q24 15 27 13L39 7Q42 6 42 10V23Q42 26 39 28L24 35Z" fill={yellow} />
      </>
    )}
  </g>
);

const Laptop = () => (
  <g strokeLinejoin="round">
    <path d="M5 72 43 53 69 68 31 90Z" fill={gray} stroke={gray} strokeWidth="6" />
    <path d="M7 65 42 52 66 64V69L31 86 7 73Z" fill={ink} stroke={ink} strokeWidth="4" />
    <path d="M7 66 42 48 66 63 31 81Z" fill={face} stroke={face} strokeWidth="4" />
    <path d="M31 69 45 62 52 66 38 73Z" fill="white" />
    <g transform="translate(5 33) skewY(-26)">
      <rect fill={face} height="38" rx="4" width="40" />
      <rect fill={ink} height="37" rx="3" width="39" x="2" y="2" />
      <rect fill={pale} height="30" rx="2" width="33" x="5" y="5" />
    </g>
  </g>
);

const Link = ({ identify = false }: { identify?: boolean }) => (
  <>
    <Laptop />
    <path
      d={identify ? 'M48 45H78V34' : 'M48 45H84'}
      fill="none"
      stroke={identify ? gold : ink}
      strokeDasharray="4 3"
      strokeWidth="2"
    />
    <ellipse cx="90" cy="70" fill={gray} rx="17" ry="7" />
    <g transform="translate(73 39) scale(.8)">
      <Device />
    </g>
    {identify ? (
      <g data-motion="pop">
        <circle cx="78" cy="22" fill={yellow} r="14" />
        <path
          d="M74 18C75 11 88 17 80 22L78 24M78 29h.1"
          fill="none"
          stroke={ink}
          strokeLinecap="round"
          strokeWidth="3"
        />
      </g>
    ) : (
      <Fault x={61} y={45} />
    )}
  </>
);

const BrokenLink = () => (
  <>
    <g transform="translate(56 56) rotate(-22)">
      <g fill="none" stroke={ink} strokeLinecap="round" strokeWidth="9">
        <path d="M-10-7Q-12-12-20-12H-32a12 12 0 1 0 0 24H-20Q-12 12-10 7M10-7Q12-12 20-12H32a12 12 0 1 1 0 24H20Q12 12 10 7" />
      </g>
      <g transform="translate(0 -18)">
        <Sparks />
      </g>
    </g>
    <Fault x={72} y={80} />
  </>
);

const Network = () => (
  <>
    <g data-motion="tick">
      {[0, 180].map((angle) => (
        <g fill={angle ? ink : gold} key={angle} stroke={angle ? ink : gold} transform={`rotate(${angle} 56 56)`}>
          <path d="M15 52A41 41 0 0 1 91 35" fill="none" strokeWidth="7" />
          <path d="M80 36 98 25 96 44Z" />
        </g>
      ))}
    </g>
    <g stroke={ink} strokeWidth="4">
      <circle cx="56" cy="56" fill={pale} r="27" />
      <ellipse cx="56" cy="56" fill="none" rx="12" ry="27" />
      <path d="M32 45Q56 52 80 45M32 67Q56 60 80 67" fill="none" />
    </g>
    <Fault x={87} y={84} />
  </>
);

const Router = () => (
  <>
    <Shadow />
    <rect fill={face} height="30" rx="12" width="80" x="16" y="58" />
    <g stroke={ink} strokeLinecap="round" strokeWidth="7">
      <path d="M29 64 21 36M83 64 91 36" />
    </g>
    <rect fill={ink} height="21" rx="10" width="80" x="16" y="68" />
    <rect fill={yellow} height="5" rx="3" width="32" x="40" y="76" />
  </>
);

const Ip = () => (
  <path
    d="M0 0V14M8 14V0H15a4 4 0 0 1 0 8H8"
    fill="none"
    stroke={ink}
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="3.8"
  />
);

const Address = ({ local = false }: { local?: boolean }) => (
  <>
    <Shadow />
    <g transform="translate(28 10) scale(1.3)">
      <Device />
    </g>
    <g transform="translate(10 62) skewY(-6)">
      <rect fill={gold} height="31" rx="6" width="89" y="4" />
      <rect fill={yellow} height="31" rx="6" width="89" />
      <g transform="translate(9 8)">
        <Ip />
      </g>
      {local ? (
        <path
          d="M37 12L41 8V22M56 8Q48 9 48 18A4 4 0 1 0 56 18Q56 12 48 15M62 22Q70 21 70 12A4 4 0 1 0 62 12Q62 18 70 15M76 22h.1"
          fill="none"
          stroke={red}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3.2"
        />
      ) : (
        <path d="M39 16H77" stroke={ink} strokeDasharray=".1 10" strokeLinecap="round" strokeWidth="5" />
      )}
    </g>
    <Fault x={90} y={44} />
  </>
);

const Signal = () => (
  <>
    <Router />
    <g fill="none" strokeLinecap="round" strokeWidth="6">
      <path d="M30 23Q56 0 82 23M39 33Q56 18 73 33" stroke={gold} />
      <g data-motion="pulse">
        <path d="M48 43Q56 36 64 43" stroke={red} />
      </g>
    </g>
    <circle cx="56" cy="52" fill={ink} r="3" />
  </>
);

const List = () => (
  <>
    {[12, 42, 72].map((y, i) => (
      <g key={y} transform={`translate(9 ${y})`}>
        <rect fill={pale} height="26" rx="10" width="87" x="6" />
        <g transform="translate(0 -2) scale(.8)">
          <Device missing={i === 1} />
        </g>
        <path d="M41 13H61" stroke={gray} strokeLinecap="round" strokeWidth="5" />
        {i === 1 ? <Fault x={78} y={13} /> : <circle cx="78" cy="13" fill={yellow} r="6" />}
      </g>
    ))}
  </>
);
const Cloud = () => (
  <>
    <path d="M56 62V87" stroke={ink} strokeDasharray="5 3" strokeWidth="3" />
    <path d="M24 66a19 19 0 0 1 6-37 26 26 0 0 1 51 1 18 18 0 0 1 4 36Z" fill={face} />
    <circle cx="56" cy="33" fill={yellow} r="9" />
    <path d="M39 59a17 15 0 0 1 34 0Z" fill={yellow} />
    <Fault x={56} y={88} />
  </>
);

const Usb = () => (
  <>
    <Shadow />
    <path d="M73 36Q86 17 103 18" fill="none" stroke={ink} strokeWidth="10" />
    <path d="M20 50 55 23Q59 20 65 23L91 35Q95 37 95 43V54Q95 58 91 61L56 87 20 71Z" fill={ink} />
    <path d="M20 50 55 23Q59 20 65 23L91 35Q97 38 91 43L56 70Z" fill={face} />
    <g fill="white" transform="matrix(.78 .39 -1 .74 65 32)">
      <path d="M0 29V4M0 22-8 16V10M0 16 8 11V7" fill="none" stroke="white" strokeWidth="2.7" />
      <path d="M0 0 4 6H-4ZM5 5H11V11H5Z" />
      <circle cx="-8" cy="10" r="3" />
      <circle cy="28" r="3.4" />
    </g>
    <path d="M7 72 30 55 54 67V81L32 98 7 86Z" fill={gray} />
    <path d="M7 72 30 55 54 67 32 84Z" fill={pale} />
    <path d="M20 67 25 63 32 66 27 70ZM31 72 36 68 43 71 38 75ZM8 74 31 85V96L8 85Z" fill={ink} />
    <path d="M11 81 28 89" stroke={yellow} strokeDasharray="4 1" strokeWidth="4" />
    <Fault x={86} y={82} />
  </>
);
const Waiting = () => (
  <g fill="white" stroke={ink} strokeLinejoin="round" strokeWidth="3">
    <path d="M-13-16H13Q13-6 3 0Q13 6 13 16H-13Q-13 6-3 0Q-13-6-13-16Z" />
    <path d="M-16-16H16M-16 16H16" strokeLinecap="round" strokeWidth="5" />
    <path d="M-8-10H8L1-3V6Q9 8 10 13H-10Q-9 8-1 6V-3Z" fill={gold} stroke="none" />
  </g>
);
const Job = ({ issue }: { issue: Issue }) => {
  if (issue.key === 'upload_unconfirmed') {
    return (
      <>
        <Shadow />
        <g transform="translate(21 -2) skewX(-12) scale(1.2)">
          <Sheet upload />
        </g>
        <Fault unknown x={90} y={22} />
      </>
    );
  }

  if (issue.key === 'start_rejected') {
    return (
      <>
        <Shadow />
        <Sheet upload />
        <g transform="translate(75 72) scale(1.8)">
          <Fault x={0} y={0} />
        </g>
      </>
    );
  }

  return (
    <>
      <Shadow />
      {issue.key === 'start_unknown' ? (
        <g transform="translate(47 11) scale(1.3)">
          <Head />
        </g>
      ) : (
        <Sheet upload />
      )}
      <path
        d={issue.key === 'start_unknown' ? 'M65 59V76H35' : 'M72 53H90V78'}
        fill="none"
        stroke={gold}
        strokeDasharray="5 3"
        strokeWidth="3"
      />
      <g transform={issue.key === 'start_unknown' ? 'translate(31 76)' : 'translate(73 77)'}>
        <Waiting />
      </g>
      <Fault unknown x={issue.key === 'start_unknown' ? 65 : 91} y={issue.key === 'start_unknown' ? 74 : 51} />
    </>
  );
};

const MissingModule = () => (
  <>
    <Shadow />
    <g
      stroke={ink}
      strokeDasharray="1 3"
      strokeLinecap="round"
      strokeWidth="1.9"
      transform="translate(12 19) scale(1.9)"
    >
      <path d={headShape} fill={pale} />
      <path d="M2 10H36L42 3M10 17H31" fill="none" />
    </g>
    <g transform="translate(84 76) scale(1.35)">
      <Fault x={0} y={0} />
    </g>
  </>
);
const Module = () => (
  <>
    <g transform="matrix(.8 -.4 1 .54 7 75)">
      <Grid />
    </g>
    <g transform="translate(9 36) skewY(-21) scale(1.08)">
      <Head />
    </g>
    <path d="M52 43H76" stroke={gold} strokeDasharray="5 3" strokeWidth="3" />
    <g transform="translate(73 25) scale(.8)">
      <g data-motion="shake">
        <Device />
      </g>
    </g>
    <Fault x={65} y={60} />
  </>
);

const UnknownModule = () => (
  <>
    <Shadow />
    <g transform="translate(17 17) scale(1.75)">
      <Device />
    </g>
    <g transform="translate(83 75) scale(1.55)">
      <Fault unknown x={0} y={0} />
    </g>
  </>
);

const Bed = () => (
  <g transform="translate(27 53) skewX(-26) scale(1.08 1)">
    <rect fill={gold} height="40" rx="4" width="72" y="5" />
    <Grid />
  </g>
);

const Print = () => (
  <>
    <Shadow />
    <g transform="translate(8 35) skewY(-16)">
      <path d="M0 8Q0 0 8 0H57L69 14V56Q69 62 63 62H13L0 47Z" fill={face} />
      <rect fill={ink} height="51" rx="6" width="61" x="10" y="12" />
      <rect fill="white" height="24" rx="3" width="47" x="17" y="19" />
      {['#25B9DC', '#E73F85', yellow, ink].map((fill, i) => (
        <rect fill={fill} height="18" key={fill} rx="1.5" width="8" x={20 + i * 11} y="22" />
      ))}
      <path d="M25 54H55" stroke={yellow} strokeLinecap="round" strokeWidth="5" />
    </g>
    <circle cx="84" cy="67" fill="white" r="20" stroke="white" strokeWidth="3" />
    <circle cx="84" cy="67" fill="white" r="18" stroke={ink} strokeWidth="3" />
    <g data-motion="tick">
      <circle cx="84" cy="67" fill="none" r="14" />
      <path d="M84 55V67L76 71" fill="none" stroke={ink} strokeLinecap="round" strokeWidth="3" />
    </g>
    <Fault x={94} y={82} />
  </>
);

const Measure = ({ height = false }: { height?: boolean }) => (
  <>
    <Bed />
    {height ? (
      <>
        <g transform="translate(29 61) skewX(-26)">
          <rect fill={gold} height="21" rx="3" width="54" y="4" />
          <rect fill={yellow} height="21" rx="3" width="54" />
        </g>
        <path
          d="M83 17H97V72H83Z"
          fill="none"
          stroke={ink}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
        />
        <path d="M83 27H88M83 37H92M83 47H88M83 57H92" stroke={ink} strokeWidth="3" />
      </>
    ) : (
      <>
        <g transform="translate(56 72) scale(1.45)">
          <Blank />
        </g>
        <path
          d="M31 63V55H39M73 55H81V63M31 81V89H39M73 89H81V81"
          fill="none"
          stroke={ink}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3"
        />
      </>
    )}
    <g transform={height ? 'translate(-18 0)' : undefined}>
      <g data-motion={height ? 'pulse' : 'scan'}>
        <path d="M56 45V72" stroke={red} strokeDasharray={height ? undefined : '4 2'} strokeWidth="2" />
        <ellipse cx="56" cy="72" fill={red} rx="5" ry="3" stroke="white" />
      </g>
      <g transform="translate(41 8) scale(1.15)">
        <Head />
      </g>
    </g>
    <Fault x={height ? 90 : 82} y={height ? 69 : 82} />
  </>
);

export const workspace: Scenes = {
  824: () => <Convert type="art" />,
  825: () => <Convert type="missing" />,
  826: () => <Link identify />,
  827: () => <Link />,
  829: () => <Network />,
  830: (issue) => <Job issue={issue} />,
  840: () => <Address />,
  841: () => <Signal />,
  842: () => <List />,
  843: () => <Address local />,
  844: () => <Camera />,
  845: () => <Preview />,
  846: () => <Convert type="text" />,
  847: () => <Cloud />,
  848: () => <Photos />,
  849: () => <Save />,
  850: () => <Usb />,
  851: () => <Load />,
  852: () => <MissingPhotos />,
  891: () => <BrokenLink />,
  892: () => <BrokenLink />,
  915: () => <Module />,
  917: () => <MissingModule />,
  918: () => <UnknownModule />,
  919: () => <Print />,
  921: () => <Measure />,
  922: () => <Measure height />,
};

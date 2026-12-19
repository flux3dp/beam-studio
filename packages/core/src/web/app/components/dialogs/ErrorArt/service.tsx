import type { ReactNode } from 'react';

import type { Issue } from '@core/helpers/error/supportMessages';

import { face, Fault, gold, gray, ink, pale, red, type Scenes, yellow } from './parts';

const Shadow = ({ w = 39, x = 56, y = 93 }: { w?: number; x?: number; y?: number }) => (
  <ellipse cx={x} cy={y} fill={gray} opacity=".65" rx={w} ry={w * 0.2} />
);

const Cross = ({ x = 89, y = 84 }: { x?: number; y?: number }) => <Fault r={16} x={x} y={y} />;

const Question = () => (
  <g fill="white" stroke="white" strokeLinecap="round">
    <path d="M-6 -5C-5 -14 10 -12 6 -4Q5 -2 0 2" fill="none" strokeWidth="5" />
    <circle cy="9" r="2.2" />
  </g>
);

const Block = () => (
  <g>
    <path
      d="M0 13Q0 10 4 8L19 1Q22 0 25 1L41 8Q44 10 44 13V30Q44 33 41 35L25 43Q22 45 19 43L3 35Q0 33 0 30Z"
      fill={ink}
    />
    <path d="M22 22Q22 19 26 17L41 9Q44 9 44 13V30Q44 33 41 35L25 43Q22 45 22 41Z" fill={gold} />
    <path d="M2 9 19 1Q22 -1 26 1L42 9Q45 11 41 13L26 21Q22 23 18 21L2 13Q-1 11 2 9" fill={face} />
  </g>
);

const Modules = () => (
  <>
    <Shadow w={46} y={97} />
    <path d="M42 40V55M69 40V55M35 57 55 48 76 57" fill="none" stroke={ink} strokeDasharray="5 4" strokeWidth="2" />
    <g data-motion="rise">
      <g transform="translate(33 5) scale(.94)">
        <Block />
      </g>
    </g>
    <g transform="translate(10 55)">
      <Block />
    </g>
    <g transform="translate(56 55)">
      <Block />
    </g>
    <g transform="translate(91 34)">
      <g data-motion="pop">
        <circle fill={red} r="14" />
        <Question />
      </g>
    </g>
  </>
);

const Clock = () => (
  <g stroke={ink} strokeLinecap="round" strokeWidth="2.6">
    <circle fill="white" r="23" stroke="white" strokeWidth="6" />
    <path d="M0 0 3 -23A23 23 0 0 1 21 -9Z" fill={gold} stroke="none" />
    <circle fill="none" r="23" strokeWidth="3.5" />
    <path d="M0 -19v4M0 19v-4M19 0h-4M-19 0h4" />
    <g data-motion="tick">
      <circle fill="none" r="17" stroke="none" />
      <path d="M0 0 -12 6" stroke={red} />
    </g>
    <path d="M0 0 -8 -8" />
    <circle fill={ink} r="2" />
  </g>
);

const Chip = ({ late = false }: { late?: boolean }) => (
  <>
    <path d="M5 77 54 47 103 77 56 104Z" fill={gray} opacity=".65" />
    <path
      d="M15 35 33 46M25 28 43 39M35 21 53 32M74 21 60 30M85 28 70 38M96 35 78 46"
      stroke={yellow}
      strokeLinecap="round"
      strokeWidth="7"
    />
    <path d="M9 49V65Q9 69 14 72L49 94Q56 98 63 94L99 71Q103 69 103 64V49Z" fill={ink} />
    <path d="M12 44 49 20Q55 16 63 20L100 44Q107 49 99 54L63 78Q56 82 49 78L12 54Q5 49 12 44Z" fill={face} />
    <path d="M41 47 53 39Q56 37 59 39L71 47Q74 49 71 51L59 59Q56 61 53 59L41 51Q38 49 41 47Z" fill={yellow} />
    <path d="M20 66 9 73M31 73 20 80M42 80 31 87M92 66 103 73" stroke={gold} strokeLinecap="round" strokeWidth="7" />
    {late ? (
      <g transform="translate(84 77) scale(.9)">
        <Clock />
      </g>
    ) : (
      <Cross x={84} />
    )}
  </>
);

const Computer = ({ children }: { children?: ReactNode }) => (
  <>
    <path d="M6 77 43 54 74 74 28 96Q24 97 6 84Z" fill={gray} opacity=".65" />
    <path d="M6 70V79Q6 82 10 84L24 92Q27 94 31 92L70 73V65Z" fill={ink} />
    <path d="M6 74 44 54 70 67 31 87Q27 89 23 87Z" fill={face} />
    <path d="M29 76 40 70 47 74 36 80Z" fill="white" />
    <g transform="matrix(1 -.46 0 1 4 40)">
      <rect fill={face} height="36" rx="4" width="39" />
      <rect fill={ink} height="36" rx="4" width="38" x="2" y="1" />
      <rect fill={pale} height="28" rx="2" width="32" x="5" y="5" />
      {children}
    </g>
  </>
);

const Laptop = ({ search = false }: { search?: boolean }) => (
  <>
    <Computer />
    {search ? (
      <g data-motion="scan">
        <path d="M86 65 100 80" stroke={ink} strokeLinecap="round" strokeWidth="11" />
        <path d="M93 72 100 80" stroke={yellow} strokeLinecap="round" strokeWidth="9" />
        <circle cx="70" cy="49" fill="white" r="26" stroke="white" strokeWidth="6" />
        <circle cx="70" cy="49" fill="white" r="25" stroke={ink} strokeWidth="4" />
        <path
          d="M56 41 70 34 84 41V57L70 65 56 57ZM56 41 70 48 84 41M70 48V65"
          fill="none"
          stroke={ink}
          strokeDasharray="4 4"
          strokeLinecap="round"
          strokeWidth="2.5"
        />
        <g transform="translate(82 67) scale(.64)">
          <Cross x={0} y={0} />
        </g>
      </g>
    ) : (
      <>
        <path d="M46 51H81" data-motion="flow" stroke={gold} strokeDasharray="4 2" strokeWidth="1.6" />
        <Shadow w={15} x={93} y={61} />
        <g transform="translate(79 39) scale(.66 .59)">
          <Block />
        </g>
        <Shadow w={21} x={64} y={95} />
        <g transform="translate(64 74) scale(.79)">
          <Clock />
        </g>
      </>
    )}
  </>
);

const Server = ({ issue }: { issue: Issue }) => (
  <g transform="translate(2 -12) scale(1.4 1.23)">
    <Computer>
      <g transform="translate(16 17) scale(.39)">
        <Gear />
      </g>
      <g transform="translate(28 22) scale(.27)">
        <Gear color={ink} />
      </g>
    </Computer>
    {issue.key?.endsWith('permission') ? (
      <g transform="translate(40 23) scale(.4)">
        <Lock dark />
      </g>
    ) : issue.key?.endsWith('missing') ? (
      <g transform="translate(50 32) scale(.8)">
        <g data-motion="pop">
          <circle fill={red} r="14" />
          <Question />
        </g>
      </g>
    ) : (
      <g transform="translate(10 0) scale(.8)">
        <Cross x={51} y={41} />
      </g>
    )}
  </g>
);

const Signal = ({ color = ink }: { color?: string }) => (
  <g data-motion="pulse" fill="none" stroke={color} strokeLinecap="round" strokeWidth="6">
    <path d="M-21 3Q0 -13 21 3M-12 13Q0 4 12 13" />
    <circle cy="23" r="1.5" />
  </g>
);

const Lock = ({ dark = false }: { dark?: boolean }) => (
  <g>
    <path d="M18 38V23A19 19 0 0 1 56 23V38" fill="none" stroke={dark ? gold : ink} strokeWidth="9" />
    <rect fill={dark ? face : gold} height="53" rx="8" width="74" y="31" />
    <rect fill={dark ? ink : yellow} height="49" rx="7" width="68" x="6" y="35" />
    {dark ? (
      <path d="M36 59a8 8 0 1 1 8 0L48 73H32Z" fill={yellow} />
    ) : (
      <g data-motion="shake">
        <rect fill="white" height="19" rx="9" width="50" x="15" y="48" />
        {[26, 40, 54].map((x) => (
          <circle cx={x} cy="57" fill={ink} key={x} r="4" />
        ))}
      </g>
    )}
  </g>
);

const Head = () => (
  <g fill={ink}>
    <path d="M0 9L6 1Q7 0 10 0H40Q44 0 44 4V13Q44 15 42 17L37 23Q36 24 34 24H30V26A3.6 3.6 0 0 1 23 26V24H18L15 33Q13 36 11 33L8 24H3Q0 24 0 21Z" />
    <path d="M0 9L6 1Q7 0 10 0H40Q43 0 43 2L37 10Q36 11 34 11H2Q0 11 0 9" fill={face} />
    <rect fill={yellow} height="3.5" rx="2" width="23" x="8" y="16" />
    <circle cx="26.5" cy="25.6" fill="white" r="1.5" />
  </g>
);

const PreviewLink = ({ late }: { late: boolean }) => (
  <>
    <g transform="translate(6 11) scale(1.15)">
      <Head />
    </g>
    <path d="M43 45H76V57" data-motion="flow" fill="none" stroke={gold} strokeDasharray="4 3" strokeWidth="2.4" />
    <g transform="matrix(.86 .08 -.35 .65 45 52)">
      <Grid />
      <path
        d="M0 12V0H11M61 0H72V12M72 50V62H61M11 62H0V50"
        fill="none"
        stroke={ink}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="4"
      />
      {!late && <circle cx="36" cy="31" fill={yellow} r="20" />}
    </g>
    <g transform="translate(60 45) scale(.54)">
      <Cross x={0} y={0} />
    </g>
    {late && (
      <>
        <g transform="translate(66 73) scale(.74)">
          <Clock />
        </g>
        <g transform="translate(83 86) scale(.67)">
          <Cross x={0} y={0} />
        </g>
      </>
    )}
  </>
);

const Authentication = () => (
  <>
    <Shadow w={23} x={28} y={85} />
    <Shadow w={16} x={92} y={80} />
    <g transform="translate(5 23) scale(.65)">
      <Lock dark />
    </g>
    <path d="M49 60H84" data-motion="flow" stroke={ink} strokeDasharray="1 5" strokeLinecap="round" strokeWidth="3" />
    <g transform="translate(77 46) scale(.7)">
      <Block />
    </g>
    <rect fill={pale} height="15" rx="7" stroke={gray} strokeWidth="1.5" width="26" x="33" y="52" />
    {[39, 46, 53].map((x) => (
      <circle cx={x} cy="59" fill={ink} key={x} r="2" />
    ))}
    <g transform="translate(68 60) scale(.55)">
      <Cross x={0} y={0} />
    </g>
  </>
);

const Grid = () => (
  <g>
    <rect fill={gold} height="62" rx="6" width="72" y="5" />
    <rect fill="white" height="62" rx="6" stroke={gray} strokeWidth="2" width="72" />
    <path
      d="M12 0V62M24 0V62M36 0V62M48 0V62M60 0V62M0 12H72M0 25H72M0 37H72M0 50H72"
      stroke={gray}
      strokeWidth="1.1"
    />
  </g>
);

const Target = () => (
  <g>
    <circle fill={yellow} r="22" />
    <circle fill="none" r="14" stroke={ink} strokeWidth="6" />
    <circle fill={red} r="6" />
  </g>
);

const WorkArea = () => (
  <>
    <g transform="matrix(.98 .08 -.47 .72 35 47)">
      <Grid />
    </g>
    <g transform="matrix(1 .08 -.5 .77 41 11)">
      <path d="M0 8Q0 0 8 0H52L72 18V65Q72 72 65 72H0Z" fill={yellow} />
      <path d="M52 0V12Q52 18 58 18H72Z" fill={gold} />
      <path d="M14 26H56M14 37H48M14 48H37" stroke="white" strokeLinecap="round" strokeWidth="5" />
    </g>
    <path
      d="M8 77 26 42 105 48 92 75"
      data-motion="pulse"
      fill="none"
      stroke={red}
      strokeDasharray="5 4"
      strokeWidth="3"
    />
    <Cross x={84} y={83} />
  </>
);

const Fold = ({ children }: { children: ReactNode }) => (
  <g>
    <rect fill={gold} height="83" rx="8" width="60" x="19" y="13" />
    <path d="M24 88V20Q24 11 32 11H71L90 30V88Q90 97 82 97H32Q24 97 24 88" fill={pale} stroke={gray} strokeWidth="2" />
    <path d="M70 10V23Q70 31 78 31H91Z" fill={yellow} />
    <path d="M35 24H61M35 34H54" stroke={ink} strokeLinecap="round" strokeWidth="4.5" />
    {children}
  </g>
);

const Gear = ({ color = gold }: { color?: string }) => (
  <g data-motion="tick" fill={color}>
    {[0, 45, 90, 135].map((r) => (
      <rect height="44" key={r} rx="2" transform={`rotate(${r})`} width="8" x="-4" y="-22" />
    ))}
    <circle r="17" />
    <circle fill={pale} r="8" />
  </g>
);

const Tray = () => (
  <>
    <Shadow w={46} y={96} />
    <path d="M8 69 26 51H104V76L85 99 8 93Z" fill={face} />
    <g data-motion="rise">
      <g transform="matrix(.94 .08 0 .86 2 -1)">
        <Fold>
          <circle cx="56" cy="60" fill="none" r="12" stroke={red} strokeWidth="5" />
          <path d="M47 69 65 51" stroke={red} strokeWidth="5" />
        </Fold>
      </g>
    </g>
    <path d="M8 68 86 75 104 51V77L86 100 8 93Z" fill={gold} />
    <path d="M8 68 86 75V100L8 93Z" fill={ink} />
    <path d="M34 82 58 84" stroke={yellow} strokeLinecap="round" strokeWidth="7" />
  </>
);

const MissingImage = () => (
  <>
    <Shadow x={45} y={85} />
    <g transform="matrix(1 -.08 0 1 8 25)">
      <rect fill="white" height="57" rx="6" width="73" />
      <path d="M1 49 25 18 42 38 52 28 71 52V57H1Z" fill={yellow} />
      <circle cx="54" cy="15" fill={gold} r="7" />
      <rect fill="none" height="57" rx="6" stroke={ink} strokeWidth="6" width="73" />
    </g>
    <g transform="translate(70 79) rotate(-26)">
      <g fill="none" strokeLinecap="round">
        <path
          d="M-6 5Q-9 9 -14 9H-25A9 9 0 0 1 -25 -9H-14Q-9 -9 -6 -5M6 -5Q9 -9 14 -9H25A9 9 0 0 1 25 9H14Q9 9 6 5"
          stroke="white"
          strokeWidth="13"
        />
        <path
          d="M-6 5Q-9 9 -14 9H-25A9 9 0 0 1 -25 -9H-14Q-9 -9 -6 -5M6 -5Q9 -9 14 -9H25A9 9 0 0 1 25 9H14Q9 9 6 5"
          stroke={gold}
          strokeWidth="6"
        />
        <path d="M0 -8V-15M0 8V15M-5 -11 -8 -15M5 11 8 15" data-motion="pop" stroke={red} strokeWidth="3" />
      </g>
    </g>
  </>
);

const InvalidSvg = () => (
  <>
    <Shadow />
    <Fold>
      <path d="M35 66C35 41 77 41 77 66" fill="none" stroke={ink} strokeWidth="3" />
      {[
        [35, 66],
        [56, 47],
        [77, 66],
      ].map(([x, y]) => (
        <rect fill={yellow} height="8" key={x} rx="1" stroke={ink} strokeWidth="2" width="8" x={x - 4} y={y - 4} />
      ))}
      <g data-motion="glitch">
        <path d="M57 98 66 88 73 90 76 81 82 83 91 74V91Q91 98 84 98Z" fill={red} stroke="white" strokeWidth="2" />
      </g>
    </Fold>
  </>
);

const IP = () => (
  <path d="M0 0H8V38H0ZM15 0H31A13 13 0 0 1 31 26H23V38H15ZM23 8V18H31A5 5 0 0 0 31 8Z" fill={ink} fillRule="evenodd" />
);

const Address = ({ invalid = false }: { invalid?: boolean }) => (
  <>
    <Shadow w={26} y={57} />
    <g transform="matrix(1 -.14 0 1 34 20)">
      <IP />
    </g>
    {[5, 32, 59, 86].map((x) => (
      <g key={x}>
        <rect fill={gray} height="20" rx="5" width="20" x={x} y="70" />
        <rect fill={pale} height="19" rx="5" stroke={gray} strokeWidth="1.6" width="20" x={x} y="67" />
        {x !== 86 && <circle cx={x + 23.5} cy="83" fill={ink} r="2" />}
      </g>
    ))}
    {invalid ? <Cross x={86} y={78} /> : <path d="M12 71V82" data-motion="pulse" stroke={ink} strokeWidth="2.5" />}
  </>
);

const MissingAddress = () => (
  <>
    <Shadow w={24} x={29} y={69} />
    <Shadow w={22} x={85} y={94} />
    <path d="M28 54Q28 76 69 76" data-motion="flow" fill="none" stroke={ink} strokeDasharray="3 5" strokeWidth="3" />
    <g transform="matrix(1 -.32 0 1 6 31)">
      <rect fill={gold} height="42" rx="7" width="45" x="-2" y="-3" />
      <rect fill={yellow} height="42" rx="7" width="45" />
      <g transform="translate(8 8) scale(.68)">
        <IP />
      </g>
    </g>
    <g transform="translate(64 50) scale(.97)">
      <Block />
    </g>
    <g transform="translate(50 74) scale(.7)">
      <Cross x={0} y={0} />
    </g>
  </>
);

const Arrow = ({ color = yellow }: { color?: string }) => (
  <path
    d="M-6 0V-21H-17L0 -38 17 -21H6V0Z"
    data-motion="rise"
    fill={color}
    stroke={color}
    strokeLinejoin="round"
    strokeWidth="3"
  />
);

const Update = ({ failed = false }: { failed?: boolean }) => (
  <>
    <Shadow w={41} y={88} />
    <g transform="matrix(.96 .23 -.36 .88 33 10)">
      <g stroke={gold} strokeLinecap="round" strokeWidth="8">
        <path d="M3 21H-10M3 38H-10M3 55H-10" />
      </g>
      <rect fill={ink} height="70" rx="9" width="72" y="10" />
      <rect fill={face} height="70" rx="9" width="72" />
      <path
        d="M19 75V85M36 75V85M53 75V85M72 21H82M72 38H82M72 55H82"
        stroke={gold}
        strokeLinecap="round"
        strokeWidth="8"
      />
      {failed ? (
        <path d="M36 38V62" data-motion="flow" stroke="white" strokeDasharray="6 5" strokeWidth="4" />
      ) : (
        <g data-motion="tick" fill="none" stroke="white" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4">
          <path d="M11 32C15 4 53 4 60 28L51 24M60 28L62 18M61 38C57 66 19 66 12 42L21 46M12 42L10 52" />
        </g>
      )}
      <g transform={failed ? 'translate(36 35) scale(.69)' : 'translate(36 48) scale(.67)'}>
        <Arrow />
      </g>
    </g>
    {failed && <Cross x={82} y={83} />}
  </>
);

const Card = () => (
  <>
    <Shadow />
    <g transform="matrix(1 -.16 0 1 19 19)">
      <path d="M0 23 23 0H62L68 4V85H6Q0 85 0 79Z" fill={gold} />
      <path d="M6 27 29 4H65Q71 4 71 10V81Q71 87 65 87H12Q6 87 6 81Z" fill={yellow} />
      {[25, 36, 47, 58].map((x) => (
        <rect fill={ink} height={x === 25 ? 12 : 18} key={x} rx="1.5" width="7" x={x} y={x === 25 ? 16 : 10} />
      ))}
      <g transform="translate(39 73) scale(.92)">
        <Arrow color="white" />
      </g>
    </g>
  </>
);

const Calibration = () => (
  <>
    <g transform="matrix(1 .08 -.4 1 33 21)">
      <Grid />
      <g transform="translate(36 31)">
        <Target />
      </g>
    </g>
    <path
      d="M29 28V17H40M95 21H106V32M18 88H7V77"
      fill="none"
      stroke={ink}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3"
    />
    <Cross x={87} y={82} />
  </>
);

const Analyze = () => (
  <>
    <g transform="matrix(.81 .13 -.27 1 48 19)">
      <Grid />
    </g>
    <g fill="none" stroke={ink} strokeWidth="2.5">
      <circle cx="65" cy="58" r="9" strokeDasharray="5 3" />
      <path d="M65 45V52M65 64V71M52 58H59M71 58H78" />
    </g>
    <path
      d="M82 32V39M82 47V54M71 43H78M86 43H93"
      data-motion="scan"
      stroke={red}
      strokeLinecap="round"
      strokeWidth="3.5"
    />
    <Shadow w={16} x={21} y={85} />
    <g transform="translate(5 36) scale(1.07)">
      <Head />
    </g>
  </>
);

const Test = () => (
  <>
    <g transform="translate(52 21) scale(1.5 1.15)">
      <Signal color={gold} />
    </g>
    <Shadow y={94} />
    <path d="M15 91A36 36 0 0 1 87 91Z" fill={ink} />
    <path d="M51 61V67M30 70 34 74M72 70 68 74" stroke="white" strokeLinecap="round" strokeWidth="3" />
    <g data-motion="tick">
      <circle cx="51" cy="84" fill="none" r="25" />
      <path d="M51 89 23 79Q21 76 25 75L53 79Z" fill={red} />
    </g>
    <circle cx="51" cy="84" fill="white" r="6" />
    <Cross x={87} y={84} />
  </>
);

const Protocol = () => (
  <>
    <Shadow w={21} x={26} y={78} />
    <Shadow w={21} x={85} y={87} />
    <g transform="translate(17 59) rotate(-16)">
      <ellipse fill={gold} rx="13" ry="16" />
      <path d="M8 -5H31L36 0 30 6 26 3 22 8 18 4H8Z" fill={ink} />
      <ellipse cx="4" fill={ink} rx="12" ry="16" />
      <ellipse cx="4" fill="white" rx="6" ry="8" />
    </g>
    <path
      d="M57 31 63 39 55 47 62 55 55 63 61 71 55 79"
      data-motion="shake"
      fill="none"
      stroke={red}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="4"
    />
    <g transform="translate(68 27) scale(.53 .68)">
      <Lock />
    </g>
  </>
);

const Unknown = () => (
  <>
    <Computer />
    <path d="M45 54H87" data-motion="flow" stroke={gold} strokeDasharray="4 3" strokeWidth="2" />
    <Shadow w={16} x={91} y={72} />
    <g transform="translate(76 42) scale(.7)">
      <Block />
    </g>
    <g transform="translate(60 54)">
      <g data-motion="pop">
        <circle fill={red} r="14" stroke="white" strokeWidth="2" />
        <Question />
      </g>
    </g>
  </>
);

const Download = () => (
  <>
    <path d="M21 63A14 14 0 0 1 20 35A23 23 0 0 1 63 25Q79 20 81 36A14 14 0 0 1 81 63Z" fill={yellow} />
    <path d="M38 26H50V40H60L44 56 28 40H38Z" fill="white" />
    <path d="M68 17 62 29 68 31 59 45" fill="none" stroke="white" strokeWidth="10" />
    <path d="M68 17 62 29 68 31 59 45" data-motion="pulse" fill="none" stroke={red} strokeWidth="5" />
    <path
      d="M31 67V83Q31 89 37 89H66"
      data-motion="flow"
      fill="none"
      stroke={gold}
      strokeDasharray="6 4"
      strokeWidth="3"
    />
    <Shadow w={20} x={85} y={99} />
    <g transform="translate(64 65) scale(.95 .82)">
      <Block />
    </g>
  </>
);

export const service: Scenes = {
  401: () => <Chip />,
  402: () => <Modules />,
  801: () => <Laptop search />,
  802: (issue) => <Server issue={issue} />,
  803: ({ key }) => <PreviewLink late={key === 'start_preview_timeout'} />,
  804: () => <WorkArea />,
  805: () => <Laptop />,
  806: ({ key }) => (
    <>
      <Shadow />
      <Fold>
        <g transform="translate(55 65)">{key === 'calibration_task_failed' ? <Target /> : <Gear />}</g>
      </Fold>
      <Cross x={81} />
    </>
  ),
  807: () => <Tray />,
  808: () => <MissingImage />,
  809: () => <InvalidSvg />,
  810: () => <Authentication />,
  811: () => (
    <>
      <Shadow />
      <g transform="matrix(1 -.15 0 1 15 19)">
        <Lock />
      </g>
      <Cross x={86} />
    </>
  ),
  812: () => <MissingAddress />,
  814: ({ key }) => (key === 'sd_card' ? <Card /> : <Update />),
  815: () => <Calibration />,
  816: () => <Analyze />,
  817: () => <Test />,
  818: ({ key }) => <Address invalid={key === 'invalid_ip'} />,
  820: () => <Protocol />,
  821: () => <Unknown />,
  822: () => <Update failed />,
  823: () => <Download />,
  928: () => <Chip late />,
};

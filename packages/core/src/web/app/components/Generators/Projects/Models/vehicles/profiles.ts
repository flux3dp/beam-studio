import paper from 'paper';

import { contour, rect } from '../../Workshop/geometry';

// Profiles face right. Draw in a common 110 mm coordinate system, then scale
// the body and its windows together. Hardware stays at its specified diameter.
const coupe = () => ({
  body: contour(
    'M0 17Q0 13 4 13L19 11L35 2Q39 0 45 0H58Q63 0 67 3L81 12L102 16Q110 18 110 25V30Q110 36 104 36H6Q0 36 0 30',
  ),
  trim: [
    contour('M43 16H44L45 29Q45 31 47 31H69Q71 31 71 29L72 16H73L72 29Q72 32 69 32H47Q44 32 44 29'),
    rect(47, 17, 7, 2, 0.7),
    contour('M2 17H6L8 21H2'),
    contour('M97 19L104 21L107 25L102 24'),
  ],
  windows: [contour('M27 11L38 4Q40 3 45 3H46V13H28Q25 13 27 11'), contour('M49 3H58Q62 3 65 5L76 13H49')],
});

const pickup = () => ({
  body: contour('M0 20Q0 18 2 18H36V20H41V4Q41 0 45 0H68Q71 0 73 3L82 18H101Q108 18 108 26V35L110 36V40L105 43H6L0 40'),
  trim: [
    rect(4, 21, 34, 1.6, 0.8),
    rect(4, 25, 34, 1.6, 0.8),
    contour('M43 20H44V35Q44 37 46 37H73Q75 37 75 35V20H76V35Q76 38 73 38H46Q43 38 43 35'),
    rect(46, 22, 6, 2, 1),
    rect(3, 29, 5, 7, 0.7),
    ...[85, 89, 93].map((x) => rect(x, 22, 2, 5, 1)),
    rect(100, 23, 6, 4, 2),
    rect(37, 39, 40, 1.5, 0.4),
  ],
  windows: [contour('M46 18V6Q46 4 48 4H66Q69 4 70 6L77 18')],
});

const camper = () => ({
  // Both rack feet are part of the through-cut profile. The opening beneath
  // the board and the swept fin remain visible through all six plies.
  body: contour(
    'M0 25Q0 14 11 14H31V11H15Q11 11 13 8L22 7Q23 4 19 1Q20 0 22 0Q27 0 33 6H72Q88 6 95 10L94 11H75V14H88Q97 14 100 23L110 44V57Q110 63 104 63H6Q0 63 0 57',
  ),
  trim: [
    contour('M4 38H99L106 45L98 41H4'),
    contour('M36 53Q41 43 51 44Q57 44 57 49Q52 46 50 49Q49 52 56 51Q68 48 74 53Q66 51 57 54Q43 57 46 49Q41 50 36 53'),
    ...[45, 48, 51].map((y) => rect(4, y, 6, 1.2, 0.4)),
    rect(100, 47, 6, 3, 1),
  ],
  windows: [
    rect(36, 11, 34, 3),
    ...[5, 31, 57].map((x) => rect(x, 20, 22, 14, 3)),
    contour('M83 34V20H89Q94 20 96 25L100 34'),
  ],
});

const taxi = (reverseText = false) => {
  const sign = [
    contour('M43 1.5H48V2.7H46.2V7H44.8V2.7H43'),
    contour('M48 7L50 1.5H51.5L53.5 7H52L50.75 3.2L49.5 7'),
    rect(50.24, 5.4, 1.02, 1.05),
    contour('M54 1.5H55.6L56.8 3.2L58 1.5H59.6L57.6 4.2L59.6 7H58L56.8 5.3L55.6 7H54L56 4.2'),
    rect(60.5, 1.5, 1.5, 5.5),
  ];

  if (reverseText) for (const stroke of sign) stroke.scale(-1, 1, new paper.Point(52.5, 4.25));

  return {
    body: contour(
      'M0 25Q0 21 4 21L15 20L26 10Q28 8 32 8H39L41 0H64L66 8H69Q73 8 75 11L85 21L104 23Q110 24 110 31V38Q110 44 104 44H6Q0 44 0 38',
    ),
    trim: [
      ...sign,
      rect(5, 26, 7, 3, 1.5),
      rect(98, 27, 7, 3, 1.5),
      ...[32, 57].map((x) => rect(x, 24, 6, 1.6, 0.8)),
      ...Array.from({ length: 13 }, (_, i) => rect(35.5 + i * 3, 29 + (i % 2) * 3.2, 2.8, 3)),
    ],
    windows: [contour('M21 21L31 11H49V21'), contour('M53 11H69Q71 11 73 14L79 21H53')],
  };
};

// Reflect only the lettering about its own centre before the far skin is
// mirrored. Each stencil stroke is a single filled contour without counters.
export const policeWord = (cx: number, cy: number, reverseText: boolean, height = 6): paper.Path[] => {
  const police = [
    contour('M38 33V25H42L43 26V29L42 30H40.5V28.5H41.5V26.5H39.5V33'),
    contour('M46.6 25V26.5H45.5V31.5H46.6V33H45L44 32V26L45 25'),
    contour('M47.4 25H49L50 26V32L49 33H47.4V31.5H48.5V26.5H47.4'),
    contour('M51 25H52.6V31.4H56V33H51'),
    rect(57, 25, 1.6, 8),
    contour('M65 28H63.4V26.6H61.4V31.4H63.4V30H65V32L64 33H60.8L59.8 32V26L60.8 25H64L65 26'),
    contour('M66.2 25H71V26.5H67.8V28.2H70.5V29.8H67.8V31.5H71V33H66.2'),
  ];

  const scale = height / 8;
  const center = new paper.Point(54.5, 29);
  const offset = new paper.Point(cx, cy).subtract(center);

  for (const stroke of police) {
    stroke.scale(reverseText ? -scale : scale, scale, center);
    stroke.translate(offset);
  }

  return police;
};

const patrol = (reverseText = false, _passenger = false, clearWidth = 33) => {
  // As the wheels approach each other, move up the door into the space
  // between their shoulders. At y=25 the widest tyre leaves 3 mm extra.
  const width = Math.min(33, clearWidth < 12 ? clearWidth + 3 : clearWidth);
  const height = (width * 8) / 33;
  const center = clearWidth < 12 ? 25 - height / 2 : 25 + height / 2;

  return {
    body: contour(
      'M0 23Q0 18 4 18L15 17L32 7Q35 5 41 5H43L44 0H53V2H56V0H65L66 5Q69 5 73 9L85 19L104 22Q108 23 108 27V31L110 33V39L103 43H7L0 39',
    ),
    trim: [
      ...policeWord(55, center, reverseText, height),
      rect(45, 1.2, 7, 2.8, 0.6),
      rect(57, 1.2, 7, 2.8, 0.6),
      contour('M4 21H36L32 25H15L10 23H4'),
      contour('M73 22L103 25L97 28L76 26'),
      rect(55 - width / 2, center + height / 2 + 1, width, 1.5, 0.75),
      rect(3, 26, 6, 3, 1),
      rect(101, 29, 5, 3, 1),
      rect(102, 34, 6, 1, 0.5),
      rect(102, 36, 6, 1, 0.5),
    ],
    windows: [contour('M22 17L34 10V17'), rect(37, 9, 12, 9, 0.5), contour('M53 9H64Q67 9 70 12L78 19L53 18')],
  };
};

const ambulance = () => ({
  body: contour(
    'M0 5Q0 0 5 0H59Q63 0 63 4V10H72L73 5H84L85 10Q88 10 90 14L98 29L106 31Q110 32 110 36V50L106 54H4Q0 54 0 50',
  ),
  trim: [
    rect(75, 6.5, 7, 2.5, 0.7),
    ...[4, 51].map((x) => rect(x, 3, 8, 3, 1)),
    // Six rays flank a central staff picked out in unengraved wood.
    contour('M20 6H17V12L11 8L7 15L13 18L7 21L11 28L17 24V30H20V24Q17 22 20 19V16Q17 14 20 11'),
    contour('M22 6H25V12L31 8L35 15L29 18L35 21L31 28L25 24V30H22V21Q25 19 22 16V13Q25 11 22 9'),
    contour('M38 29V13Q38 10 41 10H56Q59 10 59 13V48H38V31H39V47H58V13Q58 11 56 11H41Q39 11 39 13V29'),
    rect(41, 30, 2, 5, 0.5),
    rect(3, 35, 33, 4),
    rect(41, 36, 15, 3),
    rect(63, 15, 1, 24, 0.5),
    rect(68, 31, 6, 2, 1),
    rect(67, 35, 31, 3, 1),
    rect(101, 35, 6, 4, 1),
  ],
  windows: [contour('M68 27V15Q68 14 69 14H84Q86 14 87 16L93 27')],
});

const van = (_reverseText = false, passenger = false) => ({
  body: contour('M0 6Q0 0 6 0H74Q81 0 85 6L97 22L106 26Q110 28 110 33V43Q110 48 105 48H5Q0 48 0 43'),
  trim: [
    ...(passenger
      ? []
      : [
          contour('M5 22V8Q5 5 8 5H30V6H8Q6 6 6 8V21H30V22'),
          contour('M34 22V8Q34 5 37 5H58Q61 5 61 8V44H34V24H35V43H60V8Q60 6 58 6H37Q35 6 35 8V22'),
        ]),
    rect(5, 26, 27, 1.8, 0.8),
    rect(56, 24, 2, 6, 0.7),
    rect(68, 26, 6, 2, 1),
    rect(63, 5, 1, 37, 0.5),
    rect(36, 37, 23, 4, 0.6),
    rect(65, 37, 11, 4, 0.6),
    rect(3, 30, 4, 8, 1),
    contour('M96 27L105 30L106 33H100'),
  ],
  windows: [
    ...(passenger ? [rect(5, 5, 25, 17, 2), rect(34, 5, 25, 17, 2)] : []),
    contour('M68 22V5H74Q79 5 82 10L91 22'),
  ],
});

const suv = () => ({
  body: contour(
    'M0 23L7 9Q8 6 12 6H17L20 0H60L63 6H66Q70 6 73 9L87 21L104 23Q109 24 109 30V36L110 38V43L102 46H8L0 42',
  ),
  trim: [
    contour('M3 24H11L8 30H3'),
    contour('M96 25L105 26L106 30H101'),
    ...[35, 58].map((x) => rect(x, 25, 6, 2, 1)),
    rect(53, 24, 1, 15, 0.5),
    rect(38, 40.5, 34, 2.5, 1),
    ...[68, 72, 76].map((x) => contour(`M${x} 25h2l-2 5h-2`)),
  ],
  windows: [
    rect(23, 3, 34, 3),
    contour('M7 20L12 9H26V20'),
    rect(30, 9, 21, 11, 1),
    contour('M55 9H65Q68 9 70 11L80 21H55'),
  ],
});

const fireEngine = () => ({
  body: contour(
    'M0 17Q0 14 3 14H9V10H4V0H68V10H61V14H71V10Q71 7 74 7H80L81 2H94L95 7H101Q106 7 107 13L110 29V51Q110 55 106 55H4Q0 55 0 51',
  ),
  trim: [
    rect(83, 3.5, 9, 2.5, 0.6),
    ...[19, 22.5, 26, 29.5, 33].map((y) => rect(6, y, 29, 1.8, 0.8)),
    rect(39, 18, 1, 19, 0.5),
    rect(69, 17, 1, 24, 0.5),
    contour('M55 16Q56 22 61 25Q65 32 57 36Q59 32 54 28Q55 33 51 36Q43 31 49 22L50 26Q54 23 55 16'),
    rect(4, 38, 61, 2, 1),
    rect(75, 32, 6, 2, 1),
    rect(74, 37, 24, 3, 1),
    rect(102, 35, 5, 5, 1),
  ],
  windows: [
    ...Array.from({ length: 9 }, (_, i) =>
      contour(`M${8 + i * 6.5} ${i % 2 ? 2.7 : 7.3}l2.6 ${i % 2 ? 4.6 : -4.6}l2.6 ${i % 2 ? -4.6 : 4.6}`),
    ),
    rect(76, 12, 7, 16, 1),
    contour('M86 28V12H100Q102 12 103 16L105 28'),
  ],
});

const bus = () => ({
  body: contour('M0 10Q0 4 6 4H21L26 0H68L73 4H99Q108 4 109 15L110 35V46Q110 52 104 52H6Q0 52 0 46'),
  trim: [
    rect(78, 6.5, 23, 3, 1),
    ...[8, 11, 14].map((x) => rect(x, 6.5, 1.5, 3, 0.75)),
    rect(4, 30, 54, 1.2),
    rect(59, 10, 1, 39),
    rect(68, 10, 1, 37),
    rect(76, 10, 1, 39),
    rect(60.8, 48, 14.4, 1),
    rect(4, 37, 4, 6, 1),
    rect(102, 37, 5, 4, 1),
  ],
  windows: [
    ...Array.from({ length: 4 }, (_, i) => rect(5 + i * 13.5, 12, 10, 15, 1)),
    rect(61, 12, 5.5, 33, 0.8),
    rect(70, 12, 5, 33, 0.8),
    contour('M81 27V12H101Q104 12 104 16L105 27'),
  ],
});

const rally = (reverseText = false) => {
  const seven = contour('M50 23H61V26L55 36H51L57 26H50');

  if (reverseText) seven.scale(-1, 1);

  return {
    body: contour('M0 24L9 8L3 5V1H19L23 0H57Q62 0 67 4L84 17L103 21Q110 23 110 30V36L107 37L110 41H4L0 37'),
    trim: [
      seven,
      contour('M8 17L14 7H18L13 17'),
      contour('M47 38V20H55V21H48V37H55V38'),
      contour('M64 38V20H56V21H63V37H56V38'),
      contour('M5 20L40 22L31 24L46 29L38 28L44 34L23 24'),
      contour('M34 32L46 36L46 38L34 36'),
      contour('M65 34L81 21L86 22L80 24L72 33L76 32L69 38H65'),
      contour('M96 23L105 26L106 30H102'),
    ],
    windows: [contour('M18 15L23 5H41V15'), contour('M45 5H56Q61 5 64 8L75 16H45')],
  };
};

// The articulated excavator uses its own chassis builder in both modes.
const excavator = (): never => {
  throw new Error('Use the articulated excavator builder');
};

export const laminatedHeights = [36, 43, 63, 44, 43, 54, 48, 48, 46, 55, 52, 41];

type Profile = (reverseText?: boolean, passenger?: boolean, clearWidth?: number) => ReturnType<typeof coupe>;

export const profiles: Profile[] = [
  coupe,
  pickup,
  camper,
  taxi,
  patrol,
  ambulance,
  excavator,
  van,
  suv,
  fireEngine,
  bus,
  rally,
];

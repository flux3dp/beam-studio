import { contour, rect } from '../../Workshop/geometry';

// Profiles face right. Draw in a common 110 mm coordinate system, then scale
// the body and its windows together. Hardware stays at its specified diameter.
const coupe = () => ({
  body: contour(
    'M0 17Q0 13 4 13L19 11L35 2Q39 0 45 0H58Q63 0 67 3L81 12L102 16Q110 18 110 25V30Q110 36 104 36H6Q0 36 0 30',
  ),
  trim: [
    contour('M8 17H52L48 21H9'),
    contour('M54 17H59L55 21H50'),
    contour('M61 17H66L62 21H57'),
    contour('M68 17L94 20L91 21H64'),
    rect(4, 22, 7, 2, 1),
    rect(98, 21, 7, 3, 1.5),
  ],
  windows: [contour('M31 10L39 5Q41 4 45 4H48V12H31Q28 12 31 10'), contour('M52 4H58Q62 4 65 6L74 12H52')],
});

const pickup = () => ({
  body: contour('M0 20Q0 18 2 18H41V4Q41 0 45 0H68Q71 0 73 3L82 18H101Q110 18 110 26V38Q110 43 105 43H5Q0 43 0 38'),
  trim: [
    rect(4, 21, 34, 1.6, 0.8),
    rect(4, 25, 34, 1.6, 0.8),
    rect(41, 20, 1, 19, 0.5),
    rect(46, 22, 6, 2, 1),
    rect(76, 21, 1, 18, 0.5),
    ...[85, 89, 93].map((x) => rect(x, 22, 2, 5, 1)),
    rect(100, 23, 6, 4, 2),
    contour('M61 22L63 27L69 28L64 32L66 38L61 34L56 38L58 32L53 28L59 27'),
  ],
  windows: [contour('M46 18V6Q46 4 48 4H66Q69 4 70 6L77 18')],
});

const camper = () => ({
  body: contour('M0 11Q0 0 11 0H88Q97 0 100 9L110 30V43Q110 49 104 49H6Q0 49 0 43'),
  trim: [
    contour('M4 24H102L103 27H4'),
    contour('M34 39Q51 27 62 34Q70 39 78 31Q73 44 60 39Q48 34 34 39'),
    rect(6, 30, 7, 3, 1.5),
    rect(98, 31, 8, 4, 2),
  ],
  windows: [...[5, 31, 57].map((x) => rect(x, 6, 22, 14, 3)), contour('M83 20V6H89Q94 6 96 11L100 20')],
});

const taxi = () => ({
  body: contour(
    'M0 25Q0 21 4 21L15 20L26 8Q28 6 32 6H44L46 0H60L62 6H69Q73 6 75 9L85 21L104 23Q110 24 110 31V38Q110 44 104 44H6Q0 44 0 38',
  ),
  trim: [
    rect(48, 2, 10, 2, 1),
    rect(5, 26, 7, 3, 1.5),
    rect(98, 27, 7, 3, 1.5),
    ...[32, 57].map((x) => rect(x, 24, 6, 1.6, 0.8)),
    ...Array.from({ length: 15 }, (_, i) => rect(32.5 + i * 3, 29 + (i % 2) * 3.2, 2.8, 3)),
  ],
  windows: [contour('M21 21L30 10H49V21'), contour('M53 10H69Q71 10 73 13L79 21H53')],
});

export const profiles = [coupe, pickup, camper, taxi];

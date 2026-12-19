import paper from 'paper';

import type { Flourish } from '../types';

import { circle, compound } from './geometry';

// Original filled artwork, drawn around the origin on a 60-unit high strip.
// Reflect only the side elements so the centre ornament never engraves twice.
const reflect = (d: string) => {
  const copy = compound(d);

  copy.scale(-1, 1, new paper.Point(0, 0));

  return d + ' ' + copy.pathData;
};

const dot = (x: number, y: number, r: number) => circle(x, y, r).pathData;
const diamond = (x: number, y: number, w: number, h: number) => `M${x - w} ${y} l${w} ${-h} ${w} ${h} ${-w} ${h} Z`;
const star = 'M0 -30 C4 -9 7 -5 24 0 C7 5 4 9 0 30 C-4 9 -7 5 -24 0 C-7 -5 -4 -9 0 -30 Z';

// Each concentric wave is a single closed crescent, including at small sizes.
function wave(x: number, y: number, r: number, rings: number) {
  const paths: string[] = [];
  const spacing = r / rings;

  for (let i = 0; i < rings; i++) {
    const a = r - i * spacing;
    const b = a - spacing * 0.48;

    paths.push(`M${x - a} ${y} a${a} ${a} 0 0 1 ${2 * a} 0 h${b - a} a${b} ${b} 0 0 0 ${-2 * b} 0 Z`);
  }

  return paths.join(' ');
}

// Offset rows of fans. The smaller waves occupy the valleys between the three
// crests and leave narrow channels of unengraved wood across the strip.
const sea = (small: boolean) => wave(0, 0, 30, small ? 2 : 3) + reflect(wave(55, 4, 21, 2) + wave(28, 30, 21, 2));

const pine = (x: number, y: number, s: number) => {
  const item = compound(
    'M0 -50 L11 -29 L6 -30 L15 -15 L9 -17 L19 -2 L3 -5 L3 0 H-3 V-5 L-19 -2 L-9 -17 L-15 -15 L-6 -30 L-11 -29 Z',
  );

  item.scale(s, new paper.Point(0, 0));
  item.translate(new paper.Point(x, y));

  return item.pathData;
};

const laurel = (small: boolean) => {
  const leaves = [
    'M21 4 C24 -8 31 -19 51 -22 C46 -8 35 1 21 4 Z',
    'M28 18 C47 15 55 20 65 30 C49 33 36 28 28 18 Z',
    'M57 2 C64 -11 74 -19 92 -18 C85 -6 73 2 57 2 Z',
    'M73 14 C89 9 103 11 116 19 C101 26 86 24 73 14 Z',
    'M99 -6 C105 -17 117 -26 133 -26 C127 -13 113 -7 99 -6 Z',
    'M123 -6 C138 -16 152 -20 171 -16 C156 -6 138 -4 123 -6 Z',
  ];

  return (
    diamond(0, 4, 10, 15) +
    reflect('M14 7 Q63 12 116 -4 Q68 18 14 12 Z' + leaves.join(' ') + (small ? '' : dot(53, -9, 4) + dot(119, 4, 4)))
  );
};

// A central lily, two counter-curving scrolls and split acanthus tips.
const fleur = (small: boolean) =>
  'M0 -30 C-15 -14 -4 -7 0 7 C4 -7 15 -14 0 -30 Z M-15 11 H15 L12 16 H-12 Z M0 20 L6 20 L0 30 L-6 20 Z' +
  reflect(
    'M7 7 C12 -22 38 -21 31 -5 C25 -12 17 -6 12 7 Z' +
      'M21 14 C57 -5 63 -32 92 -24 C120 -14 97 19 82 3 C73 -7 90 -12 90 -4 C89 -1 87 -1 86 -1 C98 3 100 -21 80 -19 C59 -17 50 14 21 14 Z' +
      'M35 23 C62 19 63 -2 74 -3 C72 4 78 13 89 15 C68 25 65 13 55 22 Q44 28 35 23 Z' +
      (small
        ? ''
        : 'M111 -12 C128 -8 131 9 153 10 C126 18 117 5 111 -12 Z M105 2 Q110 14 125 21 Q100 25 105 2 Z' +
          'M108 -21 Q131 -24 147 -3 Q128 -12 108 -21 Z'),
  );

// The foot of a cartouche tapers to a pendant, with upright leaves at each
// shoulder. It pairs with the lily without turning the heraldic badge upside down.
export function cartoucheFoot(small: boolean) {
  return (
    diamond(0, 11, 10, 19) +
    reflect(
      'M14 12 C54 19 57 -21 91 -18 C119 -16 108 17 89 9 C75 3 86 -10 93 -4 C96 -1 92 3 90 2 C100 7 106 -11 89 -11 C61 -10 53 31 14 17 Z' +
        'M15 5 Q30 -13 53 -9 Q42 3 15 5 Z M17 -2 Q20 -22 38 -26 Q34 -15 17 -2 Z' +
        (small ? '' : 'M111 7 Q126 -3 126 -25 Q109 -17 111 7 Z M115 15 Q137 -4 153 0 Q141 18 115 15 Z'),
    )
  );
}

// The fan has separate flutes with open negative space between the rays.
const fan = (small: boolean) => {
  const rays = [diamond(0, -4, 5, 26)];
  const count = small ? 2 : 3;

  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const x = t * 62;
    const y = -30 + 33 * t * t;
    const w = small ? 10 : 7;

    rays.push(reflect(`M${t * 20 + 2} 21 L${x - w} ${y + 3} L${x + w} ${y - 1} L${t * 20 + 6} 21 Z`));
  }

  return rays.join(' ') + 'M-27 25 H27 L22 30 H-22 Z';
};

export function plateMotif(style: Flourish, small: boolean): string {
  if (style === 'fleur') return fleur(small);

  if (style === 'laurel') return laurel(small);

  if (style === 'spark') return star + reflect(diamond(44, 0, 6, 10) + dot(67, 0, 3.6));

  if (style === 'wave') {
    if (small) return sea(true);

    return sea(small) + reflect(wave(103, 4, 21, 2) + wave(78, 30, 21, 2) + wave(128, 30, 21, 2));
  }

  if (style === 'deco') {
    return (
      fan(small) +
      reflect('M38 22 L45 16 H76 V4 H100 V-8 H139 V-3 H106 V10 H82 V22 Z M91 18 H115 V6 H156 V11 H121 V24 H91 Z')
    );
  }

  return [
    'M-101 25 L-49 -14 L-34 -5 L-3 -30 L31 0 L47 -9 L94 25 H75 L47 -1 L30 10 L-4 -21 L-28 9 L-47 -5 L-83 25 Z',
    'M-36 25 L-4 -11 L-14 10 L-5 7 L-15 25 Z M-5 25 L0 13 L7 15 L3 4 L25 25 Z',
    dot(37, -21, 8),
    pine(-165, 25, 0.56),
    pine(-133, 22, 0.92),
    pine(116, 24, 0.55),
    pine(150, 25, 1.04),
  ].join(' ');
}

// Compact counterparts for repeating around a perimeter, on a 60-unit strip.
export function rimMotif(style: Flourish, small: boolean): string {
  if (style === 'deco') {
    const item = compound(fan(small));

    item.scale(0.58, 0.94, new paper.Point(0, 0));

    return item.pathData;
  }

  if (style === 'spark') return star;

  if (style === 'wave') return sea(small);

  if (style === 'alpine') return pine(0, 28, 1.1);

  if (style === 'laurel') {
    return 'M-37 0 Q-4 -9 37 0 Q-2 6 -37 0 Z M-24 -8 Q-9 -32 21 -28 Q8 -10 -24 -8 Z M-24 8 Q-9 32 21 28 Q8 10 -24 8 Z';
  }

  return (
    'M0 -30 Q-14 -16 0 6 Q14 -16 0 -30 Z M-16 11 H16 L12 16 H-12 Z M0 30 L-6 20 H6 Z' +
    reflect('M7 6 C16 -28 46 -14 32 3 C29 -6 20 -5 14 6 Z')
  );
}

export function plateStrip(style: Flourish, span: number | undefined, depth: number, foot = false, beaded = false) {
  const scale = depth / 60;
  const compactStar = beaded && style === 'spark';
  const centre = compound(foot ? cartoucheFoot(depth < 40) : compactStar ? star : plateMotif(style, depth < 40));
  const start = centre.bounds.right + 14;
  const parts = [centre.pathData];

  // Preserve the leader at short spans. Fit the entire drawing together so
  // enabling the control always adds two visible lines, even for short names.
  if (span !== undefined) {
    const end = Math.max(start + 88, span / (2 * scale));
    const tip = style === 'deco' ? end : end - 16;
    const line = style === 'wave' ? 21 : style === 'alpine' ? 23 : 0;
    const rise = foot ? -1 : 1;
    const terminal = style === 'alpine' ? 2.3 : 1.5;
    const tail =
      style === 'fleur'
        ? `M${start - 6} ${rise * 10} C${start + 24} ${rise * 8} ${start + 22} ${-3 * rise} ${tip} ${-1.5 * rise} V${1.5 * rise} C${start + 30} ${2 * rise} ${start + 23} ${rise * 18} ${start - 6} ${rise * 10} Z`
        : style === 'deco'
          ? `M${start} -2.5 H${tip} V2.5 H${start} Z M${start + 8} 10 H${start + (tip - start) * 0.66} V14 H${start + 8} Z`
          : `M${start} ${line - 3} L${tip} ${line - terminal} V${line + terminal} L${start} ${line + 3} Z`;

    const finial = style === 'laurel' || style === 'wave' ? dot(end - 5, line, 4.5) : diamond(end - 5, line, 5, 8);

    parts.push(reflect(style === 'deco' ? tail : tail + finial));
  }

  const item = compound(parts.join(' '));

  item.scale(span ? span / item.bounds.width : scale, depth / item.bounds.height, new paper.Point(0, 0));

  return item;
}

// The tree line stays upright on the lower rim, even below a shield point.
export function scenicBase() {
  return [
    pine(-130, 6, 0.54),
    pine(-98, 5, 0.91),
    pine(-61, 6, 0.68),
    pine(25, 5, 0.56),
    pine(87, 6, 1.0),
    pine(122, 6, 0.63),
    'M-150 15 Q-72 6 148 14 Q15 23 -150 15 Z M-87 27 Q-41 18 40 26 Q-24 34 -87 27 Z',
  ].join(' ');
}

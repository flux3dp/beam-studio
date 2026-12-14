import paper from 'paper';

import {
  circle,
  compound,
  engraving,
  fitText,
  isSoundGeometry,
  roundedRect,
} from '../../../dialogs/RecipeGenerator/builders/geometry';
import { SCENE_PER_MM } from '../../../dialogs/RecipeGenerator/constants';
import type { Mark, TextInk } from '../../../dialogs/RecipeGenerator/types';
import { part } from '../parts';
import type { Builder, Plan, ProjectId } from '../types';

import { joined } from './joined';

const finish = (cut: paper.PathItem[], labels: Array<Mark | null>): null | Plan => {
  const marks = engraving(labels.filter((s): s is Mark => !!s));
  const { engrave } = marks;

  if (engrave.length !== labels.length || !isSoundGeometry(cut as Array<paper.CompoundPath | paper.Path>, engrave)) {
    return null;
  }

  const bounds = cut.map((item) => item.bounds).reduce((a, b) => a.unite(b));

  return { cut: cut.map((p) => p.pathData), ...marks, heightMm: bounds.height / 10, widthMm: bounds.width / 10 };
};

const label = (d: TextInk, x: number, y: number, width: number, height: number) =>
  fitText(d, { height, width, x: x - width / 2, y: y - height / 2 }, height);

const sparkle = (x: number, y: number, r: number) =>
  new paper.Path.Star({ center: [x, y], insert: false, points: 4, radius1: r, radius2: r * 0.32 }).pathData;

const divider = (x: number, y: number, length: number) => {
  const half = length / 2 - 45;

  return (
    sparkle(x, y, 25) +
    [x - length / 2, x + 45]
      .map((left) => roundedRect({ height: 6, width: half, x: left, y: y - 3 }, 3).pathData)
      .join('')
  );
};

const family: Builder = ({ lines: [title, ...names], outline, values: { columns, hole, width } }) => {
  if (!title || !names.length) return null;

  const w = width * 10;
  const cols = Math.min(names.length, columns);
  const rows = Math.ceil(names.length / cols);
  const h = 635 + rows * 230;
  const cut = [
    circle(135, 110, hole * 5),
    circle(w - 135, 110, hole * 5),
    new paper.Path({
      closed: true,
      insert: false,
      segments: [
        [85, 0],
        [w - 85, 0],
        [w, 85],
        [w, h - 85],
        [w - 85, h],
        [85, h],
        [0, h - 85],
        [0, 85],
      ],
    }),
  ];
  const art = [label(outline(title), w / 2, 310, w - 220, 220), divider(w / 2, 510, w * 0.62)];
  const cell = (w - 160) / cols;

  names.forEach((name, i) => {
    const row = Math.floor(i / cols);
    const count = Math.min(cols, names.length - row * cols);
    const x = w / 2 + ((i % cols) - (count - 1) / 2) * cell;
    const y = 680 + row * 230;

    if (i % cols) art.push(circle(x - cell / 2, y, 12).pathData);

    art.push(label(outline(name), x, y, cell - 72, 108));
  });

  return finish(cut, art);
};

const address: Builder = ({ lines: [number, street], outline, values: { height, hole, width } }) => {
  if (!number) return null;

  const w = width * 10;
  const h = height * 10;
  const inset = hole * 5 + 55;
  const inner = w - 4 * inset;
  const cut = [
    circle(inset, h / 2, hole * 5),
    circle(w - inset, h / 2, hole * 5),
    roundedRect({ height: h, width: w, x: 0, y: 0 }, h * 0.14),
  ];
  const art = [label(outline(number), w / 2, h * (street ? 0.36 : 0.5), inner, h * (street ? 0.45 : 0.7))];

  if (street) {
    art.push(divider(w / 2, h * 0.68, inner * 0.8), label(outline(street), w / 2, h * 0.825, inner, h * 0.14));
  }

  return finish(cut, art);
};

const puzzle: Builder = ({ lines: [word], outline, values: { gap, stock, tile } }) => {
  if (!word) return null;

  const letters = Array.from(
    new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word),
    (g) => g.segment,
  ).filter((s) => s.trim());

  if (!letters.length) return null;

  const size = tile * 10;
  const opening = size + gap * 20;
  const pitch = opening + 50;
  const width = pitch * letters.length + 110;
  const height = opening + 200;
  const socketTop = 120;
  const cut: paper.PathItem[] = [];
  const art: Array<Mark | null> = [];
  const tiles: Array<ReturnType<typeof part>> = [];

  for (const [i, letter] of letters.entries()) {
    const x = 80 + i * pitch;
    const cx = x + opening / 2;
    const socket = roundedRect({ height: opening, width: opening, x, y: socketTop }, 40 + gap * 10);
    const y = 2 * (height + 40);

    cut.push(socket.unite(circle(cx, socketTop, 60), { insert: false }));

    // Center on the square opening. Including its finger notch would shift the tile up by 3 mm.
    const centerX = (cx - width / 2) / SCENE_PER_MM;
    const centerY = (height / 2 - socketTop - opening / 2) / SCENE_PER_MM;

    tiles.push({ ...part(`Tile ${i + 1}`, [cut.length], stock, [centerX, centerY, stock * 1.5]), color: '#f3d7aa' });
    cut.push(roundedRect({ height: size, width: size, x: cx - size / 2, y }, 40));
    art.push(label(outline(letter), cx, y + size / 2, size * 0.68, size * 0.6));
  }

  const frame = cut.length;

  for (const y of [0, height + 40]) cut.push(roundedRect({ height, width, x: 0, y }, 65));

  const plan = finish(cut, art);

  if (!plan) return null;

  return {
    ...plan,
    parts: [
      part('Back', [frame + 1], stock, [0, 0, stock / 2]),
      part('Frame', [...letters.map((_, i) => 2 * i), frame], stock, [0, 0, stock * 1.5]),
      ...tiles,
    ],
  };
};

// Three pointed leaves form a small crown above each guest.
const crown = (x: number, y: number, scale: number) => {
  const leaves = compound(
    'M0 0Q-42 -39 0 -89Q42 -39 0 0ZM-14 6Q-69 10 -89 -49Q-31 -53 -14 6ZM14 6Q69 10 89 -49Q31 -53 14 6Z',
  );

  leaves.scale(scale, new paper.Point(0, 0));
  leaves.translate(new paper.Point(x, y));

  return leaves.pathData;
};

const cards: Builder = ({ lines, outline, values: { columns, height, width } }) => {
  const cut: paper.Path[] = [];
  const art: Array<Mark | null> = [];
  const h = height * 10;
  let x = 0;

  for (const [i, name] of lines.entries()) {
    const d = outline(name);
    const ink = compound(d).bounds;

    if (!ink.height) return null;

    const w = Math.min(width * 10, Math.max(480, (h * 0.31 * ink.width) / ink.height + 190));
    const y = Math.floor(i / columns) * (h + 40);

    if (i % columns === 0) x = 0;

    cut.push(
      new paper.Path({
        insert: false,
        pathData: `M${x},${y + h} v${-h * 0.6} c0,${(-h * 8) / 15} ${w},${(-h * 8) / 15} ${w},0 v${h * 0.6}Z`,
      }),
    );
    art.push(crown(x + w / 2, y + h * 0.32, h / 460), label(d, x + w / 2, y + h * 0.64, w - 160, h * 0.31));
    x += w + 40;
  }

  return finish(cut, art);
};

const topper: Builder = ({ lines, outline, values: { diameter, stem } }) => {
  if (!lines.length) return null;

  const r = diameter * 5;
  const disc = new paper.Path({ closed: true, insert: false });

  for (let i = 0; i < 40; i++) {
    const theta = (i * Math.PI) / 20;
    const radius = i % 2 ? r * 0.94 : r;

    disc.add(new paper.Point(r + radius * Math.cos(theta), r + radius * Math.sin(theta)));
  }
  disc.smooth({ type: 'catmull-rom' });

  const end = 2 * r + stem * 10;
  const pick = new paper.Path({
    closed: true,
    insert: false,
    segments: [
      [r - 40, 1.8 * r],
      [r + 40, 1.8 * r],
      [r + 28, end - 105],
      [r, end],
      [r - 28, end - 105],
    ],
  });
  const art = lines.map((s, i) =>
    label(outline(s), r, r + (i - (lines.length - 1) / 2) * r * 0.42, r * 1.48, r * (lines.length === 1 ? 0.54 : 0.32)),
  );

  for (const sign of [-1, 1]) {
    art.push(
      sparkle(r, r + sign * r * 0.65, r * 0.12) +
        [-1, 1].map((side) => sparkle(r + side * r * 0.235, r + sign * r * 0.595, r * 0.054)).join(''),
    );
  }

  return finish([disc.unite(pick, { insert: false })], art);
};

export const builders: Partial<Record<ProjectId, Builder>> = {
  G01: joined,
  G02: family,
  G03: cards,
  G05: puzzle,
  G06: topper,
  G11: address,
};

import paper from 'paper';

import {
  circle,
  compound,
  engraving,
  fitInto,
  fitText,
  roundedRect,
} from '../../../dialogs/RecipeGenerator/builders/geometry';
import { SCENE_PER_MM as mm } from '../../../dialogs/RecipeGenerator/constants';
import type { LabelPlacement, RecipePart, TextInk } from '../../../dialogs/RecipeGenerator/types';
import { part } from '../parts';
import type { Builder, Plan, ProjectId, WorkareaMm } from '../types';

import { printSize } from './printSize';

// All coordinates below are scene units. Place artwork by its optical centre.
const box = (cx: number, cy: number, width: number, height: number) => ({
  height,
  width,
  x: cx - width / 2,
  y: cy - height / 2,
});

const art = (d: string, x: number, y: number, width: number, height = width) => {
  const item = compound(d);

  fitInto(item, box(x, y, width, height));

  return item.pathData;
};

const label = (d: TextInk, x: number, y: number, width: number, height: number) =>
  fitText(d, box(x, y, width, height), height);

const glint = 'M0 -5Q.7 -.8 4 0Q.7 .8 0 5Q-.7 .8 -4 0Q-.7 -.8 0 -5Z';
const rule = (x: number, y: number, width: number) => roundedRect(box(x, y, width, 0.45 * mm), 0.2 * mm).pathData;

const paw = [
  'M-10 6 C-10 3 -6 1 -4 -2 Q0 -7 4 -2 C6 1 10 3 10 6 C10 13 4 9 0 9 C-4 9 -10 13 -10 6 Z',
  'M-8 -10 C-8 -16 -2 -16 -1 -10 C0 -3 -7 -3 -8 -10 Z',
  'M8 -10 C8 -16 2 -16 1 -10 C0 -3 7 -3 8 -10 Z',
  'M-13 -2 C-17 -8 -11 -11 -8 -5 C-5 0 -10 3 -13 -2 Z',
  'M13 -2 C17 -8 11 -11 8 -5 C5 0 10 3 13 -2 Z',
].join('');

const petTag: Builder = ({ lines, outline, values }) => {
  const w = values.width * mm;
  const r = (values.hole * mm) / 2;
  const shield =
    'M50 0C68 0 77 15 94 17Q100 18 100 25V52C100 84 64 110 50 110C36 110 0 84 0 52V25Q0 18 6 17C23 15 32 0 50 0Z';
  const name = label(outline(lines[0]), w / 2, 0.714 * w, 0.68 * w, 0.17 * w);

  if (!name || 0.15 * w - r < 2 * mm) return null;

  return {
    cut: [circle(w / 2, 0.15 * w, r).pathData, art(shield, w / 2, 0.55 * w, w, 1.1 * w)],
    ...engraving([
      art(paw, w / 2, 0.434 * w, 0.315 * w),
      art(glint, 0.22 * w, 0.43 * w, 0.085 * w),
      art(glint, 0.78 * w, 0.43 * w, 0.085 * w),
      name,
      rule(w / 2, 0.9 * w, 0.2 * w),
    ]),
    heightMm: values.width * 1.1,
    widthMm: values.width,
  };
};

const tag: Builder = ({ lines, outline, values }) => {
  const { layers, margin, side, stock } = values;
  const w = values.width * mm;
  const h = values.height * mm;
  const inset = layers ? 0 : values.inset * mm;
  const r = (values.hole * mm) / 2;
  const faceHeight = h - 2 * inset;
  const cy = faceHeight / 2;
  const holeCenter = inset + r + margin * mm;
  const cx = side ? w - holeCenter : holeCenter;
  const edge = inset + 4 * mm;
  const nearRing = holeCenter + r + 3 * mm;
  const left = side ? edge : nearRing;
  const right = side ? w - nearRing : w - edge;
  const textX = (left + right) / 2;
  const baseY = faceHeight + 3 * mm;

  if (faceHeight < 2 * r + 6 * mm || right - left < 12 * mm) return null;

  const name = label(outline(lines[0]), textX, cy, right - left, 0.44 * faceHeight);

  if (!name) return null;

  // Offset the diagonal edges by the same normal distance as the horizontal edges.
  const plate = (y: number, margin: number) => {
    const bevel = faceHeight * 0.17 + (2 - Math.SQRT2) * (inset - margin);
    const x = margin + bevel;
    const top = y + margin;
    const bottom = y + h - margin;

    return `M${x} ${top}H${w - x}L${w - margin} ${top + bevel}V${bottom - bevel}L${w - x} ${bottom}H${x}L${margin} ${bottom - bevel}V${top + bevel}Z`;
  };

  return {
    cut: layers
      ? [circle(cx, cy, r).pathData, plate(0, 0)]
      : [circle(cx, cy, r).pathData, circle(cx, baseY + h / 2, r).pathData, plate(-inset, inset), plate(baseY, 0)],
    ...engraving([
      name,
      ...[-1, 1].map((side) => {
        const y = cy + side * 0.34 * faceHeight;
        const span = right - left;

        return (
          rule(textX, y, span * 0.58) +
          art(glint, textX + side * 0.37 * span, y, Math.min(0.13 * faceHeight, 0.1 * span))
        );
      }),
    ]),
    heightMm: layers ? values.height : (values.height - values.inset) * 2 + 3,
    parts: layers
      ? [part('Tag', [0, 1], stock, [0, 0, stock / 2])]
      : [
          part('Base', [1, 3], stock, [0, 0, stock / 2]),
          { ...part('Face', [0, 2], stock, [0, 0, 1.5 * stock]), color: '#f3d7aa' },
        ],
    widthMm: values.width,
  };
};

const peaks = [
  'M0 31L28 2L47 22L64 6L90 31H84L64 12L47 28L28 8L6 31Z',
  'M16 31L28 19L40 31Z M55 31L64 22L74 31Z',
  'M41 6A5 5 0 1 0 51 6A5 5 0 1 0 41 6Z',
  'M0 36H90V38H0Z M20 43H70V45H20Z',
].join('');

const luggage: Builder = ({ lines, outline, values }) => {
  const w = values.width * mm;
  const h = values.height * mm;
  const sw = values.slotWidth * mm;
  const sh = values.slotHeight * mm;
  const corner = Math.min(0.17 * w, 0.125 * h);
  const slotY = corner + sh / 2;
  const top = slotY + sh / 2;
  const room = h - top;

  if (sw > w - 8 * mm || sh > sw || room < 40 * mm) return null;

  const edge = `M${corner} 0H${w - corner}L${w} ${corner}V${h - 40}q0 40 -40 40H40q-40 0 -40 -40V${corner}Z`;
  const name = label(outline(lines[0]), w / 2, top + room * (lines[1] ? 0.615 : 0.68), 0.8 * w, room * 0.15);
  const code = lines[1] && label(outline(lines[1]), w / 2, top + room * 0.82, 0.62 * w, room * 0.1);

  if (!name || code === null) return null;

  return {
    cut: [roundedRect(box(w / 2, slotY, sw, sh), Math.min(mm, sh / 4)).pathData, edge],
    ...engraving([art(peaks, w / 2, top + room * 0.28, 0.74 * w, 0.38 * room), name, ...(code ? [code] : [])]),
    heightMm: values.height,
    widthMm: values.width,
  };
};

const arch: Builder = ({ lines, outline, values }) => {
  const { border, openingHeight, openingWidth } = values;
  const widthMm = openingWidth + 2 * border;
  const rise = Math.min(widthMm * 0.18, 1.5 * border);
  const heightMm = openingHeight + 2 * border + rise;
  const w = widthMm * mm;
  const h = heightMm * mm;
  const b = border * mm;
  const crown = rise * mm;
  const edge = `M0 ${crown}Q${w / 2} ${-crown} ${w} ${crown}V${h - 30}q0 30 -30 30H30q-30 0 -30 -30Z`;
  const caption = lines[0] && label(outline(lines[0]), w / 2, h - b / 2, w - b * 2, b * 0.57);

  if (caption === null) return null;

  const opening = roundedRect({ height: openingHeight * mm, width: openingWidth * mm, x: b, y: crown + b }, 1.5 * mm);
  const sun = 'M-14 0A14 14 0 0 1 14 0Z M-48 4H48V6H-48Z M-25 10H25V12H-25Z';
  const rays = Array.from({ length: 11 }, (_, i) => {
    const theta = ((i + 1) * Math.PI) / 12;
    const radius = i % 2 ? 26 : 34;

    return `M${18 * Math.cos(theta - 0.06)} ${-18 * Math.sin(theta - 0.06)}L${radius * Math.cos(theta)} ${-radius * Math.sin(theta)}L${18 * Math.cos(theta + 0.06)} ${-18 * Math.sin(theta + 0.06)}Z`;
  });

  return {
    cut: [opening.pathData, edge],
    ...engraving([
      art(sun + rays.join(''), w / 2, (crown + b) / 2, 0.74 * w, 0.76 * (crown + b)),
      ...(caption ? [caption] : []),
    ]),
    heightMm,
    widthMm,
  };
};

// Keep the batch roughly landscape and move each part's cuts and engraving together.
const batch = (
  width: number,
  height: number,
  count: number,
  make: (index: number) => null | Pick<Plan, 'cut' | 'engrave' | 'labels' | 'parts'>,
  area?: WorkareaMm,
  limit = 0,
): null | Plan => {
  const dx = width + 3;
  const dy = height + 3;
  // Keep an oversize item at full scale so the dialog can report its actual dimensions.
  const maxCols = area ? Math.max(1, Math.floor((area.width + 3 + 1e-7) / dx)) : count;
  const maxRows = area ? Math.max(1, Math.floor((area.height + 3 + 1e-7) / dy)) : count;
  const capacity = Math.min(count, limit || count, maxCols * maxRows);
  const preferred = Math.ceil(Math.sqrt((1.5 * capacity * dy) / dx));
  const cols = Math.min(capacity, maxCols, Math.max(preferred, Math.ceil(capacity / maxRows)));
  const pages = Array.from({ length: Math.ceil(count / capacity) }, (): number[] => []);
  const engravePages = pages.map((): number[] => []);
  const cut: string[] = [];
  const parts: RecipePart[] = [];
  const engrave: string[] = [];
  const labels: Record<number, LabelPlacement> = {};

  for (let i = 0; i < count; i++) {
    const part = make(i);

    if (!part) return null;

    const page = Math.floor(i / capacity);
    const slot = i % capacity;
    const offset = new paper.Point((slot % cols) * dx * mm, Math.floor(slot / cols) * dy * mm);

    for (const [index, label] of Object.entries(part.labels ?? {})) {
      labels[engrave.length + Number(index)] = { ...label, x: label.x + offset.x, y: label.y + offset.y };
    }

    const move = (d: string) => {
      const path = compound(d);

      path.translate(offset);

      return path.pathData;
    };

    // Global row numbers keep pieces on different sheets apart in the assembled view.
    for (const piece of part.parts ?? []) {
      const [x, y, z] = piece.position;

      parts.push({
        ...piece,
        cuts: piece.cuts.map((index) => index + cut.length),
        name: `${piece.name} ${i + 1}`,
        position: [x + (i % cols) * dx, y - Math.floor(i / cols) * dy, z],
      });
    }
    pages[page].push(...part.cut.map((_, j) => cut.length + j));
    engravePages[page].push(...part.engrave.map((_, j) => engrave.length + j));
    cut.push(...part.cut.map(move));
    engrave.push(...part.engrave.map(move));
  }

  return {
    cut,
    engrave,
    ...(Object.keys(labels).length && { labels }),
    heightMm: Math.ceil(capacity / cols) * dy - 3,
    ...(pages.length > 1 && { engravePages, pages }),
    ...(parts.length && { parts }),
    widthMm: cols * dx - 3,
  };
};

const keychain: Builder = (input) => {
  const first = tag(input);

  if (!first || input.lines.length === 1) return first;

  return batch(
    first.widthMm,
    first.heightMm,
    input.lines.length,
    (i) => (i === 0 ? first : tag({ ...input, lines: [input.lines[i]] })),
    input.workarea,
    input.values.perSheet,
  );
};

const frame: Builder = (input) => {
  const { lines, outline, values } = input;

  if (!values.layout) return arch(input);

  const { back, border, corners, extra, overlap, separate, stock } = values;
  const { height, openingHeight, openingWidth, outerHeight, outerWidth, width } = printSize(values);

  if (
    openingHeight <= 0 ||
    openingWidth <= 0 ||
    border < overlap + 3 ||
    (values.paper === 2 && values.printWidth > values.printHeight)
  ) {
    return null;
  }

  const w = outerWidth * mm;
  const h = outerHeight * mm;
  const b = border * mm;
  const bottom = (border + extra) * mm;
  const corner = b * 0.45;
  const caption = lines[0] && label(outline(lines[0]), w / 2, h - bottom / 2, w - b * 2, bottom * 0.54);

  if (caption === null) return null;

  // Keep landscape frames in a single column. All pieces retain the same local orientation.
  const horizontal = w <= h;
  const place = (index: number, path: paper.Path) => {
    if (!separate) {
      path.translate(new paper.Point(horizontal ? index * (w + 3 * mm) : 0, horizontal ? 0 : index * (h + 3 * mm)));
    }

    return path.pathData;
  };
  const edge = () =>
    corners === 1
      ? new paper.Path({
          insert: false,
          pathData: `M${corner} 0H${w - corner}L${w} ${corner}V${h - corner}L${w - corner} ${h}H${corner}L0 ${h - corner}V${corner}Z`,
        })
      : roundedRect({ height: h, width: w, x: 0, y: 0 }, corners === 2 ? 0 : corner);
  const opening = roundedRect({ height: openingHeight * mm, width: openingWidth * mm, x: b, y: b }, 0);
  const cut = [opening.pathData, place(0, edge())];
  const parts = [part('Frame', [0, 1], stock, [0, 0, (back + 0.5) * stock])];

  if (back === 2) {
    // Top-loading spacer. Leave 0.25 mm clearance on either side, and a semicircular finger recess in the back.
    const rail = (border - overlap - 0.25) * mm;
    const reach = (border - overlap + height) * mm;
    const pocket = roundedRect({ height: reach + mm, width: w - 2 * rail, x: rail, y: -mm }, 0);
    const spacer = edge().subtract(pocket, { insert: false });
    const radius = Math.min((width * mm) / 4, b + 5 * mm);
    const recess = circle(w / 2, 0, radius);
    const backing = edge().subtract(recess, { insert: false });

    if (!(backing instanceof paper.Path) || !(spacer instanceof paper.Path)) return null;

    cut.push(place(1, spacer), place(2, backing));
    parts.push(part('Spacer', [2], stock, [0, 0, stock * 1.5]), part('Back', [3], stock, [0, 0, stock / 2]));
  } else if (back) {
    cut.push(place(1, edge()));
    parts.push(part('Back', [2], stock, [0, 0, stock / 2]));
  }

  return {
    cut,
    ...engraving(caption ? [caption] : []),
    heightMm: horizontal || separate ? outerHeight : outerHeight + back * (outerHeight + 3),
    ...(back && { parts }),
    ...(back && separate && { engraveOnFirstPage: true, pages: parts.map(({ cuts }) => cuts) }),
    widthMm: horizontal && !separate ? outerWidth + back * (outerWidth + 3) : outerWidth,
  };
};

const markers: Builder = ({ lines, outline, values }) => {
  const { gap, height, width } = values;
  const w = width * mm;
  const h = height * mm;
  const r = (gap * mm) / 2;
  const cy = h / 2;
  const stem = Math.min(w * 0.27, cy);
  const end = w - cy;
  const left = stem + r + 2 * mm;
  const right = w - 0.18 * h;
  const lip = (cy - r) / 2;

  if (lip < 2 * mm || end < stem || right - left < 11 * mm || !lines.length) return null;

  // A single continuous cut, including the two rounded lips of the open channel.
  const edge = `M${lip} 0H${end}A${cy} ${cy} 0 0 1 ${end} ${h}H${lip}
    a${lip} ${lip} 0 0 1 0 ${-2 * lip}H${stem}a${r} ${r} 0 0 0 0 ${-2 * r}H${lip}
    a${lip} ${lip} 0 0 1 0 ${-2 * lip}Z`;
  const sprig = 'M0 12Q-15 12 -18 1Q-4 1 0 12Z M2 12Q6 -2 20 -3Q17 10 2 12Z';

  return batch(width, height, lines.length, (i) => {
    const name = label(outline(lines[i]), (left + right) / 2, 0.55 * h, right - left, 0.31 * h);

    if (!name) return null;

    return {
      cut: [edge],
      ...engraving([name, art(sprig, (left + right) / 2, h * 0.245, Math.min(0.36 * h, 0.55 * (right - left)))]),
    };
  });
};

const tickets: Builder = ({ lines, outline, values, workarea }) => {
  const { count, height, start, width } = values;
  const w = width * mm;
  const h = height * mm;
  const split = w * 0.71;
  const notch = Math.min(0.1 * h, 0.05 * w);
  const edge = `M0 0H${split - notch}a${notch} ${notch} 0 0 0 ${2 * notch} 0H${w}V${h}
     H${split + notch}a${notch} ${notch} 0 0 0 ${-2 * notch} 0H0Z`;
  const title = label(outline(lines[0]), split / 2, h / 2, split * 0.8, 0.32 * h);

  if (!title) return null;

  const dots = Array.from({ length: 9 }, (_, i) => circle(split, h * (0.18 + 0.08 * i), 0.35 * mm).pathData);
  const bands = [0.2, 0.8].map(
    (y) =>
      rule(split * 0.28, h * y, split * 0.32) +
      art(glint, split / 2, h * y, Math.min(h * 0.14, split * 0.1)) +
      rule(split * 0.72, h * y, split * 0.32),
  );

  return batch(
    width,
    height,
    count,
    (i) => {
      const serial = String(start + i).padStart(3, '0');
      const number = label(outline(serial), (w + split) / 2, h / 2, 0.215 * w, 0.23 * h);

      return number ? { cut: [edge], ...engraving([title, number, dots.join(''), ...bands]) } : null;
    },
    workarea,
  );
};

export const builders: Partial<Record<ProjectId, Builder>> = {
  G04: petTag,
  G08: keychain,
  G12: markers,
  G13: tickets,
  G14: luggage,
  G15: frame,
};

import paper from 'paper';

import { part } from '../../parts';
import type { Builder } from '../../types';
import { contour, gap, plan, rect } from '../../Workshop/geometry';

import { footDrop, grid, project } from './catalog';

const across = [Math.SQRT1_2, 0, 0, Math.SQRT1_2] as const;
const along = [0.5, 0.5, 0.5, 0.5] as const;
const snap = (x: number) => Math.round(x * 1000) / 1000;

// Two keys per wall, centred on quarter points. Only the floor sockets receive allowance.
function edge(length: number, stock: number, dx: number, dy: number, fit = 0) {
  const step = (x: number, y = 0) => `l${dx * x - dy * y} ${dy * x + dx * y}`;
  const notch = step(0, stock) + step(length * 0.2 + fit) + step(0, -stock);
  const shoulder = length * 0.15 - fit / 2;

  return step(shoulder) + notch + step(2 * shoulder) + notch + step(shoulder);
}

// Traverse a vertical edge down or up. The same intervals form protruding
// side fingers and recessed front/back sockets, or paired divider tenons.
function joint(x: number, h: number, reach: number, fingers: number, fit: number, up = false) {
  const pitch = h / (2 * fingers + 1);
  const at = (y: number) => snap(up ? h - y : y);
  let d = '';

  for (let i = 0; i < fingers; i++) {
    d += `V${at((2 * i + 1) * pitch - fit / 2)}h${reach}V${at((2 * i + 2) * pitch + fit / 2)}H${x}`;
  }

  return d + `V${at(h)}`;
}

function rosette(cx: number, cy: number, r: number) {
  const centre = new paper.Point(cx, cy);
  const marks = [rect(cx - r * 0.09, cy - r * 0.09, 0.18 * r, 0.18 * r, r * 0.09)];

  for (let i = 0; i < 12; i++) {
    const petal = contour(
      `M${cx} ${cy - r * 0.15}c${-r * 0.16} ${-r * 0.32} ${-r * 0.12} ${-r * 0.41} 0 ${-r * 0.63}c${r * 0.12} ${r * 0.22} ${r * 0.16} ${r * 0.31} 0 ${r * 0.63}`,
    );
    const seed = rect(cx - r * 0.032, cy - r * 0.97, r * 0.064, r * 0.064, r * 0.032);

    petal.rotate(30 * i, centre);
    seed.rotate(30 * i + 15, centre);
    marks.push(petal, seed);
  }

  return marks;
}

export const build: Builder = ({ values, workarea }) => {
  if (project.check?.(values)) return null;

  const { columns, depth, fit, height, lid, rows, stock, width } = values;
  const { rise, wide, x, y } = grid(values);
  const innerWidth = width - 2 * stock;
  const innerDepth = depth - 2 * stock;
  const floor = contour(
    'M0 0' +
      edge(width, stock, 1, 0, fit) +
      `v${stock}` +
      edge(innerDepth, stock, 0, 1, fit) +
      `v${stock}` +
      edge(width, stock, -1, 0, fit) +
      `v-${stock}` +
      edge(innerDepth, stock, 0, -1, fit),
  );
  const parts = [part('Base', [], stock, [0, 0, stock / 2])];
  const sheets = [{ body: floor, holes: [] as paper.Path[], marks: [] as paper.Path[] }];
  const slot = stock + fit;
  const fingers = Math.min(4, Math.max(1, Math.floor((height / Math.max(4, stock) - 1) / 2)));
  const centres = (n: number, span: number, extra = false) =>
    Array.from({ length: n - 1 }, (_, i) => snap((i + 1 + Number(extra)) * span + (i + 0.5) * stock));
  const xs = centres(columns, x, wide);
  const ys = centres(rows, y);

  for (const sign of [-1, 1]) {
    for (const side of [false, true]) {
      const length = side ? innerDepth : width;
      const reach = side ? stock : -stock;
      const allowance = side ? 0 : fit;
      const rim = !side && lid ? `H${length / 2 - 11}c7 0 4 4 11 4s4 -4 11 -4` : '';
      const body = contour(
        `M0 0${rim}H${length}` +
          joint(length, height, reach, fingers, allowance) +
          edge(length, -stock, -1, 0) +
          joint(0, height, -reach, fingers, allowance, true),
      );
      const mortise = snap((2 * rise) / 3) - snap(rise / 3) + fit;
      const holes = (side ? ys : xs).map((at) =>
        rect(at + (side ? 0 : stock) - slot / 2, height - (rise + mortise) / 2, slot, mortise),
      );
      const center = (height + stock) / 2;

      sheets.push({ body, holes, marks: [] });
      parts.push(
        side
          ? part(sign < 0 ? 'Left' : 'Right', [], stock, [(sign * (width - stock)) / 2, 0, center], [...along])
          : part(sign < 0 ? 'Front' : 'Back', [], stock, [0, (sign * (depth - stock)) / 2, center], [...across]),
      );
    }
  }

  // Both sets have through tenons. Assemble the half-laps before fitting the walls.
  const strip = (length: number, slots: number[], top: boolean) => {
    const lap = (a: number[], dir: number) =>
      a.map((at) => `H${at - (dir * slot) / 2}V${rise / 2}h${dir * slot}V${top ? 0 : rise}`).join('');
    const body = contour(
      'M0 0' +
        (top ? lap(slots, 1) : '') +
        `H${length}` +
        joint(length, rise, stock, 1, 0) +
        (top ? '' : lap([...slots].reverse(), -1)) +
        'H0' +
        joint(0, rise, -stock, 1, 0, true),
    );

    sheets.push({ body, holes: [], marks: [] });
  };

  ys.forEach((at, i) => {
    strip(innerWidth, xs, true);
    parts.push({
      ...part(`Row ${i + 1}`, [], stock, [0, at - innerDepth / 2, stock + rise / 2], [...across]),
      color: '#b67745',
    });
  });
  xs.forEach((at, i) => {
    strip(innerDepth, ys, false);
    parts.push({
      ...part(`Column ${i + 1}`, [], stock, [at - innerWidth / 2, 0, stock + rise / 2], [...along]),
      color: '#b67745',
    });
  });

  if (lid) {
    const holes: paper.Path[] = [];
    const marks = values.ornament ? rosette(width / 2, depth / 2, Math.min(width, depth) * 0.34) : [];

    sheets.push({ body: rect(0, 0, width, depth, 2), holes, marks });
    parts.push({ ...part('Lid', [], stock, [0, 0, height + 1.5 * stock]), color: '#448782', opacity: 0.56 });

    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const px = sx * (innerWidth / 2 - 4.75);
        const py = sy * (innerDepth / 2 - stock / 2 - 0.75);
        const body = contour(`M2 0h4v${stock}h2v${footDrop}h-8v-${footDrop}h2`);

        holes.push(rect(width / 2 + px - (4 + fit) / 2, depth / 2 - py - slot / 2, 4 + fit, slot));
        sheets.push({ body, holes: [], marks: [] });
        parts.push(
          part(`Locator ${holes.length}`, [], stock, [px, py, height + stock + (stock - footDrop) / 2], [...across]),
        );
      }
    }
  }

  const lift = rise + 8;

  for (let i = 1; i < parts.length; i++) {
    const [px, py] = parts[i].position;

    if (i < 5) parts[i].spread = [Math.sign(px) * 12, Math.sign(py) * 22, 8];
    else if (i < 5 + ys.length) parts[i].spread = [0, 0, 12];
    else if (i < 5 + ys.length + xs.length) parts[i].spread = [0, 0, 12 + lift];
    else parts[i].spread = [0, 0, 12 + lift + (parts[i].opacity ? 26 : 14)];
  }

  // Keep holes and artwork attached to the parent, including negative local tenon coordinates.
  const shelves: Array<{ x: number; y: number }> = [];
  let bottom = 0;

  for (const { body, holes, marks } of [...sheets].sort(
    (a, b) => b.body.bounds.height - a.body.bounds.height || b.body.bounds.width - a.body.bounds.width,
  )) {
    const bounds = body.bounds;
    let shelf = shelves.find((s) => s.x + bounds.width <= (workarea?.width ?? 300));

    if (!shelf) {
      shelf = { x: 0, y: bottom };
      shelves.push(shelf);
      bottom += bounds.height + gap;
    }

    const move = new paper.Point(shelf.x - bounds.left, shelf.y - bounds.top);

    for (const path of [body, ...holes, ...marks]) path.translate(move);
    shelf.x += bounds.width + gap;
  }

  const holes = sheets.flatMap((sheet) => sheet.holes);
  let first = 0;

  sheets.forEach((sheet, i) => {
    parts[i].cuts = [...sheet.holes.map(() => first++), holes.length + i];
  });

  return {
    ...plan(
      sheets.map((s) => s.body),
      holes,
      sheets.flatMap((s) => s.marks),
    ),
    parts,
  };
};

import { circle } from '../../../../dialogs/RecipeGenerator/builders/geometry';
import { contour, rect } from '../../Workshop/geometry';

import type { Elevation } from './elevation';

// All measurements below are local to the clear wall, between the corner fingers.
// Divide a light only when both panes and the intervening web can be cut at 2 mm.
function elevation({ art, face, h, level, openings, peak, w, x, y }: Elevation) {
  const timber = (left: number, top: number, width: number, height: number) => {
    art.push(rect(x + left, y + top, width, height));
  };
  const lights = (left: number, top: number, width: number, height: number, count = 1) => {
    const panes = Math.max(1, Math.min(count, Math.floor((width + 2) / 4)));
    const pane = (width + 2) / panes - 2;

    for (let i = 0; i < panes; i++) openings.push(rect(x + left + i * (pane + 2), y + top, pane, height));
  };
  const brace = (from: number, to: number, start: number, end: number, size: number) => {
    art.push(contour(`M${x + from} ${y + start}L${x + to} ${y + end}v${size}L${x + from} ${y + start + size}`));
  };

  return { art, brace, entrance: face === 'front' && !level, face, h, level, lights, openings, peak, timber, w, x, y };
}

type Wall = ReturnType<typeof elevation>;

function pavilion({ art, entrance, face, h, level, lights, openings, timber, w, x, y }: Wall) {
  const mid = w / 2;
  const beam = h * 0.09;
  const post = Math.min(1.8, w * 0.045);
  const radius = Math.min(w * 0.19, h * 0.325);
  const hall = radius + 2.6;
  const bays = entrance
    ? [1.4, mid - hall, mid + hall, w - 1.4]
    : [1.4, ...(w >= 28 ? [w / 3, (2 * w) / 3] : [mid]), w - 1.4];

  timber(0.4, beam - 1, w - 0.8, 1.35);
  for (const p of bays) {
    timber(p - post / 2, beam + 0.35, post, h - beam - 1.3);

    // Two-step bracket and stone plinth.
    const cap = Math.min(2.45, p - 0.15, w - p - 0.15);
    const foot = Math.min(1.25, p - 0.15, w - p - 0.15);

    for (const sign of [-1, 1]) {
      const offset = sign === 1 ? post / 2 : -cap;

      timber(p + offset, beam + 0.35, cap - post / 2, 0.95);
    }
    timber(p - foot, h - 0.95, 2 * foot, 0.65);
  }

  if (entrance) {
    const cx = x + mid;
    const cy = y + h - 2.25 - radius;
    const outer = radius + 1.65;
    const inner = radius + 0.45;

    openings.push(circle(cx, cy, radius));
    // Segmented stone voussoirs keep the frame outside the through-cut.
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8 + 0.02;
      const b = ((i + 1) * Math.PI) / 8 - 0.02;
      const point = (r: number, t: number) => `${cx + r * Math.cos(t)} ${cy + r * Math.sin(t)}`;

      art.push(
        contour(
          `M${point(outer, a)}A${outer} ${outer} 0 0 1 ${point(outer, b)}L${point(inner, b)}A${inner} ${inner} 0 0 0 ${point(inner, a)}`,
        ),
      );
    }
  }

  for (let i = 1; i < bays.length; i++) {
    if (entrance && i === 2) continue;

    const left = bays[i - 1] + post / 2 + 0.85;
    const width = bays[i] - post - 1.7 - bays[i - 1];
    const top = level ? h * 0.23 : h * 0.28;
    const bottom = h * (face === 'back' ? 0.62 : 0.72);
    const panes = level ? 3 : 2;

    if (level) lights(left, top, width, Math.max(2, h * 0.105), panes);

    const head = level ? top + Math.max(2, h * 0.105) + 2 : top;

    lights(left, head, width, bottom - head, panes);
    timber(left - 0.55, bottom + 0.65, width + 1.1, 0.8);

    if (level) timber(left, head - 1.3, width, 0.6);

    // A repeated angular key pattern below the handrail can be engraved
    // at a finer scale than the load-bearing webs between openings.
    const cells = Math.max(1, Math.round(width / 4.5));
    const pitch = width / cells;
    const size = Math.min(pitch - 0.45, h - bottom - 3.2);
    const stroke = Math.min(0.55, size * 0.2);

    for (let k = 0; k < cells; k++) {
      const start = x + left + k * pitch;
      const side = pitch - 0.45;
      const base = y + bottom + 1.45;

      art.push(
        contour(
          `M${start} ${base}v${size}h${side}v-${size}h-${0.62 * side}v${size * 0.58}h${stroke}v-${size * 0.58 - stroke}h${0.62 * side - 2 * stroke}v${size - 2 * stroke}h-${side - 2 * stroke}v-${size - stroke}`,
        ),
      );
    }
  }
}

function tudor({ art, brace, entrance, face, h, level, lights, openings, peak, timber, w, x, y }: Wall) {
  const n = entrance ? 3 : 2;
  const t = Math.min(1.8, w * 0.048);
  const start = 0.45;
  const pitch = (w - start * 2 - t) / n;
  const lintel = h * 0.16;
  const sill = h * (level ? 0.67 : 0.61);
  const plinth = h - 1.65;

  timber(start, lintel - t, w - 2 * start, t);
  timber(start, plinth, w - 2 * start, 1.25);
  for (let i = 0; i <= n; i++) timber(start + pitch * i, lintel, t, plinth - lintel);
  for (let i = 0; i < n; i++) {
    const left = start + pitch * i + t;
    const span = pitch - t;
    const right = left + span;

    if (entrance && i === 1) {
      const door = Math.min(span - 1.5, h * 0.43);
      const jamb = y + h * 0.23 + door / 2;

      openings.push(
        contour(`M${x + (w - door) / 2} ${y + h - 2.2}V${jamb}a${door / 2} ${door / 2} 0 0 1 ${door} 0V${y + h - 2.2}`),
      );
      continue;
    }

    const reverse = (i === 0) !== (face === 'left');
    const a = reverse ? left : right;
    const b = reverse ? right : left;

    if (!level && face !== 'front' && i === 0) {
      brace(a, b, lintel, plinth - t, t);
      continue;
    }

    timber(left, sill, span, t);

    const inset = Math.max(0.9, span * 0.105);

    const glass = sill - lintel - 2.2;

    if (level && glass >= 8) {
      lights(left + inset, lintel + 1.3, span - 2 * inset, (glass - 2) / 2, 2);
      lights(left + inset, lintel + 2.3 + glass / 2, span - 2 * inset, (glass - 2) / 2, 2);
    } else {
      lights(left + inset, lintel + 1.3, span - 2 * inset, glass, 2);
    }

    if (face === 'front' && span >= 7) {
      // One continuous X keeps the crossing from being engraved twice.
      const top = y + sill + t;
      const height = plinth - sill - t;
      const weight = Math.min(height * 0.22, 1.5);
      const half = span / 2;
      const waist = (half * weight) / (height - weight);
      const mid = height / 2;

      art.push(
        contour(
          `M${x + left} ${top}l${half} ${mid - weight}l${half} -${mid - weight}v${weight}l-${half - waist} ${mid - weight}l${half - waist} ${mid - weight}v${weight}l-${half} -${mid - weight}l-${half} ${mid - weight}v-${weight}l${half - waist} -${mid - weight}l-${half - waist} -${mid - weight}`,
        ),
      );
    } else {
      brace(a, b, sill + t, plinth - t, t);
    }
  }

  if (peak) {
    // Mitre the braces against the underside of the rafters. Derive both
    // endpoints from the same line so there is no daylight at the joint.
    timber(start, 0, w - 2 * start, 1.3);
    timber(w / 2 - t / 2, -peak * 0.82, t, peak * 0.82);
    for (const sign of [-1, 1]) {
      const tip = w / 2 + (sign * t) / 2;
      const end = w / 2 + sign * w * 0.39;
      const run = end - tip;
      const rise = peak * 0.82 - t;

      const toe = 1 - t / (rise + t);
      const seat = (u: number) => `${x + tip + u * run * toe} ${y - (1 - u) * rise}`;

      art.push(contour(`M${x + tip} ${y - peak * 0.82}L${x + end} ${y}H${x + tip + run * toe}L${seat(0)}`));
      art.push(contour(`M${x + tip} ${y - t}L${seat(0.45)}L${seat(0.45 + t / (rise * 2))}L${x + tip} ${y}`));
    }
  }
}

function kyoto({ entrance, face, h, lights, peak, timber, w }: Wall) {
  const lintel = h * 0.18;
  const post = Math.min(1.25, w * 0.035);

  timber(0.45, lintel - 1.4, w - 0.9, 1.4);
  timber(0.45, lintel, post, h - lintel - 0.6);
  timber(w - 0.45 - post, lintel, post, h - lintel - 0.6);

  if (entrance) {
    const door = Math.min(w * 0.245, h * 0.5);
    const jamb = w - door - 3.2;
    const width = jamb - 6.4;

    lights(jamb, lintel + 1.1, door, h - lintel - 3.3);
    timber(jamb - 2.2, lintel, 1.3, h - lintel - 0.6);

    const count = Math.min(9, Math.floor((width + 2) / 4));

    lights(3.2, lintel + h * 0.1, width, h * 0.48, count);
    for (let i = 1; i < count; i++) timber(3.2 + ((width + 2) * i) / count - 1.35, lintel, 0.7, h * 0.65);
    timber(2.2, lintel + h * 0.65, width + 2, 1);
    timber(2.2, lintel + h * 0.72, width + 2, 0.6);
  } else {
    const street = face === 'front';
    const n = street ? 3 : 1;
    const step = (w - 4) / n;
    const windowW = street ? step - 3.6 : Math.min(step * 0.43, h * 0.64);
    const top = h * (street ? 0.265 : 0.34);
    const bottom = top + h * (street ? 0.48 : 0.27);

    for (let i = 0; i < n; i++) {
      const left = 2 + i * step + (step - windowW) / 2;
      const panes = street ? Math.min(6, Math.floor((windowW + 2) / 4)) : 1;

      lights(left, top, windowW, bottom - top, panes);
      timber(left - 0.9, bottom + 0.7, windowW + 1.8, 0.8);
      timber(left - 0.9, top - 1.2, windowW + 1.8, 0.55);
      for (let k = 1; k < panes; k++) {
        timber(left + (k * (windowW + 2)) / panes - 1.35, top - 0.65, 0.7, bottom - top + 1.35);
      }
    }
  }

  if (peak) {
    timber(w * 0.21, -peak * 0.24, w * 0.58, 0.95);
    timber(w / 2 - 0.6, -peak * 0.8, 1.2, peak * 0.56);
  }
}

function villa({ entrance, face, h, level, lights, timber, w }: Wall, frontage: number) {
  if (face !== 'front') {
    const left = face === 'left' ? w * 0.23 : 2.2;
    const width = w * 0.77 - 2.2;
    const top = h * (level ? 0.24 : 0.32);
    const pane = h * (face === 'back' ? 0.2 : 0.35);

    lights(left, top, width, pane, 2);
    timber(left - 0.5, top + pane + 0.75, width + 1, 0.7);

    return;
  }

  // Use the centreline of the whole building so the fins stay above
  // the door even when the upper storeys are narrower than the entry.
  const axis = w / 2 - frontage * 0.235;
  const door = Math.min(frontage * 0.19, h * 0.43);
  const left = axis - door / 2;
  const right = axis + door / 2;
  const glazing = right + 3;
  const width = w - glazing - 2.25;

  if (entrance) {
    const head = h * 0.145;
    const height = h - head - 1.35;
    const stile = door * 0.15;

    // Three solid staves and a recessed pull picked out in negative space.
    timber(left - 0.85, head - 1.65, door + 1.7, 0.85);
    timber(left, head, door - stile * 2 - 0.45, height);
    timber(right - stile, head, stile, height);
    timber(right - 2 * stile, head, stile, height * 0.44);
    timber(right - 2 * stile, head + height * 0.7, stile, height * 0.3);
    timber(right - 2 * stile, head + height * 0.44, stile * 0.35, height * 0.26);

    if (left >= 6) lights(left - 4, head, 2.2, height - 0.9);
  } else {
    const fins = Math.max(3, Math.floor(door / 1.8));
    const blade = door / (fins + (fins - 1) * 0.7);

    for (let i = 0; i < fins; i++) timber(left + i * blade * 1.7, 0.75, blade, h - 1.5);
  }

  const top = h * (entrance ? 0.205 : 0.245);
  const pane = h * (entrance ? 0.55 : 0.44);

  // The living room has a wide picture window and a narrower side light.
  // Above it the repeated bays read as a private ribbon of bedroom windows.
  if (entrance && width >= 8) {
    const narrow = (width - 2) / 3;

    lights(glazing, top, 2 * narrow, pane);
    lights(glazing + 2 * narrow + 2, top, narrow, pane);
  } else {
    lights(glazing, top, width, pane, width >= 34 ? 3 : 2);
  }

  timber(glazing - 0.6, top + pane + 0.75, width + 1.2, 0.8);
}

export function heritage(input: Elevation, frontage = input.w) {
  const wall = elevation(input);

  if (input.style === 3) villa(wall, frontage);
  else [pavilion, tudor, kyoto][input.style](wall);
}

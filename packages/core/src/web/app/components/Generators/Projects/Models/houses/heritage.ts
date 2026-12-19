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

    return { pane, panes };
  };
  const brace = (from: number, to: number, start: number, end: number, size: number) => {
    art.push(contour(`M${x + from} ${y + start}L${x + to} ${y + end}v${size}L${x + from} ${y + start + size}`));
  };

  return { art, brace, entrance: face === 'front' && !level, face, h, level, lights, openings, peak, timber, w, x, y };
}

type Wall = ReturnType<typeof elevation>;

function pavilion({ art, entrance, h, level, openings, timber, w, x, y }: Wall) {
  const mid = w / 2;
  const beam = h * 0.09;
  const post = Math.min(1.8, w * 0.045);
  const radius = Math.min(w * 0.19, h * 0.35);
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
    const sill = y + h - 2;
    const cy = sill - radius;
    const outer = radius + 1.65;
    const inner = radius + 0.45;

    // The lower quarter opens into a passage, leaving a continuous sill
    // above the foot tenon. The stone jambs meet the arc at 45 degrees.
    const offset = radius * Math.SQRT1_2;

    openings.push(
      contour(`M${cx - offset} ${sill}V${cy + offset}A${radius} ${radius} 0 1 1 ${cx + offset} ${cy + offset}V${sill}`),
    );
    for (const sign of [-1, 1]) {
      const a = sign * inner * Math.SQRT1_2;
      const b = sign * outer * Math.SQRT1_2;

      art.push(contour(`M${cx + a} ${cy + Math.abs(a)}L${cx + b} ${cy + Math.abs(b)}V${sill + 1.3}H${cx + a}`));
    }
    // Segmented stone voussoirs keep the frame outside the through-cut.
    for (let i = 6; i < 18; i++) {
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
    // Swept shoulders leave solid brackets below the beam, with one
    // uninterrupted view through each bay above the engraved balustrade.
    const top = beam + 1.65;
    const bottom = h * (level ? 0.66 : 0.71);
    const reach = Math.min(width * 0.23, 3.5);
    const start = x + left;
    const lintel = y + top;

    openings.push(
      contour(
        `M${start} ${y + bottom}V${lintel + reach}q${reach} 0 ${reach} -${reach}h${width - 2 * reach}q0 ${reach} ${reach} ${reach}V${y + bottom}`,
      ),
    );
    // Short pendant fretwork in the two solid spandrels above the opening.
    for (const edge of [left, left + width]) {
      const direction = edge === left ? 1 : -1;
      const span = reach * 0.66;

      if (span < 1.25) continue;

      timber(edge + (direction < 0 ? -span : 0), top - 0.42, span, 0.46);
      timber(edge + (direction < 0 ? -0.47 : 0), top + 0.04, 0.47, span - 0.35);
    }
    timber(left - 0.55, bottom + 0.65, width + 1.1, 0.8);
    timber(left - 0.55, h - 1.6, width + 1.1, 0.65);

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

function tudor({ art, brace, entrance, face, h, level, lights, peak, timber, w, x, y }: Wall) {
  const n = entrance ? 3 : 2;
  const t = Math.min(1.8, w * 0.048);
  const start = 0.45;
  const pitch = (w - start * 2 - t) / n;
  const lintel = h * 0.16;
  const sill = h * (level ? 0.69 : 0.65);
  const plinth = h - 1.65;

  timber(start, lintel - t, w - 2 * start, t);
  timber(start, plinth, w - 2 * start, 1.25);
  for (let i = 0; i <= n; i++) timber(start + pitch * i, lintel, t, plinth - lintel);
  for (let i = 0; i < n; i++) {
    const left = start + pitch * i + t;
    const span = pitch - t;
    const right = left + span;

    if (entrance && i === 1) {
      const radius = Math.min((span - 1.5) / 2, h * 0.23);
      const cx = x + w / 2;
      const spring = y + lintel + 1.1 + radius;
      const foot = y + plinth;
      const inner = radius - 0.85;

      // Engrave the arch and individual plank seams on the solid door.
      art.push(
        contour(
          `M${cx - radius} ${foot}V${spring}a${radius} ${radius} 0 0 1 ${2 * radius} 0V${foot}h-0.85V${spring}a${inner} ${inner} 0 0 0 -${2 * inner} 0V${foot}`,
        ),
      );

      const strap = 0.85;
      const upper = spring + 0.13 * (foot - spring);
      const lower = spring + 0.8 * (foot - spring);
      const reach = inner * 1.1;

      for (const top of [upper, lower]) art.push(rect(cx - inner, top, reach, strap));
      art.push(circle(cx + inner * 0.62, (upper + lower) / 2, Math.min(inner * 0.25, 0.8)));
      for (const fraction of [-0.5, 0, 0.5]) {
        const px = cx + inner * fraction;
        const head = spring - Math.sqrt(inner ** 2 - (Math.abs(inner * fraction) + 0.16) ** 2) + 0.18;
        const mid = (upper + lower) / 2;
        const breaks =
          fraction <= 0
            ? [
                [upper, strap],
                [lower, strap],
              ]
            : [[mid - 1, 2]];
        let top = head;

        for (const [end, gap] of [...breaks, [foot, 0]]) {
          art.push(rect(px - 0.15, top, 0.3, end - top));
          top = end + gap;
        }
      }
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

    const width = Math.min(span - 1.8, (sill - lintel) * 0.81);
    const glass = sill - lintel - 1.6;
    const columns = width >= 14 ? 4 : width >= 10 ? 3 : 2;
    const rows = Math.min(3, Math.max(2, Math.floor((glass + 2) / 7)));
    const step = (glass + 2) / rows;

    for (let row = 0; row < rows; row++) {
      lights(left + (span - width) / 2, lintel + 0.8 + row * step, width, step - 2, columns);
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

    // The recessed street door is solid. Split its engraved lattice at
    // the cross rails so each strip receives a single engraving pass.
    const slats = Math.max(4, Math.round(door / 1.35));
    const pitch = door / slats;
    const bottom = h - 1.2;
    const rail = (bottom - lintel) / 4;

    for (let row = 0; row < 4; row++) {
      const top = lintel + row * rail;

      for (let i = 0; i < slats; i++) {
        timber(jamb + i * pitch, top, i ? 0.45 : 0.75, rail - 0.55);
      }
      timber(jamb + door - 0.65, top, 0.65, rail - 0.55);
      timber(jamb, top + rail - 0.55, door, 0.55);
    }

    timber(jamb - 2.2, lintel, 1.3, h - lintel - 0.6);

    const count = Math.floor((width + 2) / 4);

    lights(3.2, lintel + h * 0.1, width, h * 0.48, count);
    for (let i = 1; i < count; i++) {
      const axis = 3.2 + ((width + 2) * i) / count - 1;

      for (const delta of [-0.76, 0.32]) timber(axis + delta, lintel, 0.44, h * 0.65);
    }
    timber(2.2, lintel + h * 0.65, width + 2, 1);
    timber(2.2, lintel + h * 0.72, width + 2, 0.6);
  } else {
    const street = face === 'front';
    const n = street ? 3 : 1;
    const step = (w - 4) / n;
    const windowW = street ? step - 3.1 : Math.min(step * 0.43, h * 0.64);
    const top = street ? lintel + 1.4 : h * 0.34;
    const bottom = street ? h * 0.83 : top + h * 0.27;

    for (let i = 0; i < n; i++) {
      const left = 2 + i * step + (step - windowW) / 2;
      const panes = street ? Math.floor((windowW + 2) / 4) : 1;

      lights(left, top, windowW, bottom - top, panes);
      timber(left - 0.9, bottom + 0.7, windowW + 1.8, 0.8);
      timber(left - 0.9, top - 1.2, windowW + 1.8, 0.55);

      if (street) {
        // Pair battens over the solid jambs between the three bays.
        for (const offset of [-1.23, -0.52, windowW + 0.18, windowW + 0.89]) {
          timber(left + offset, top - 0.65, 0.34, bottom - top + 1.35);
        }
      }

      for (let k = 1; k < panes; k++) {
        const axis = left + (k * (windowW + 2)) / panes - 1;

        // Twin engraved battens keep the full 2 mm structural mullion.
        for (const delta of [-0.76, 0.32]) timber(axis + delta, top - 0.65, 0.44, bottom - top + 1.35);
      }
    }
  }

  if (peak) {
    timber(w * 0.21, -peak * 0.24, w * 0.58, 0.95);
    timber(w / 2 - 0.6, -peak * 0.8, 1.2, peak * 0.56);
  }
}

function villa({ entrance, face, h, level, lights, timber, w }: Wall, frontage: number, physicalBlades: boolean) {
  if (face !== 'front') {
    const width = w * (face === 'back' ? 0.52 : level ? 0.39 : 0.25);
    const left = (w - width) / 2;

    for (const post of [0.45, w - 1.25]) timber(post, 0.7, 0.8, h - 1.4);

    const top = h * (level ? 0.24 : 0.32);
    const pane = h * (face === 'back' ? 0.2 : 0.35);

    lights(left, top, width, pane, level || face === 'back' ? 2 : 1);
    timber(left - 0.5, top + pane + 0.75, width + 1, 0.7);

    return;
  }

  // Use the centreline of the whole building so the fins stay above
  // the door even when the upper storeys are narrower than the entry.
  const axis = w / 2 + frontage * 0.235;
  const door = Math.min(frontage * 0.19, h * 0.43);
  const left = axis - door / 2;
  const right = axis + door / 2;
  const glazing = 2.25;
  // The built fin bank extends past the door jamb. Keep 3 mm of
  // wall between its first socket and the bedroom glazing.
  const bank = physicalBlades ? w / 2 + frontage * 0.07 : left;
  const width = bank - 3 - glazing;

  if (entrance) {
    const head = h * 0.145;
    const height = h - head - 1.35;
    const stile = door * 0.15;

    // Three solid staves and a recessed pull picked out in negative space.
    timber(left - 0.85, head - 1.65, door + 1.7, 0.85);
    timber(left + stile * 2 + 0.45, head, door - stile * 2 - 0.45, height);
    timber(left, head, stile, height);
    timber(left + stile, head, stile, height * 0.44);
    timber(left + stile, head + height * 0.7, stile, height * 0.3);
    timber(left + stile, head + height * 0.44, stile * 0.35, height * 0.26);

    if (w - right >= 6) lights(right + 1.8, head, 2.2, height - 0.9);
  } else if (!physicalBlades) {
    const fins = Math.max(3, Math.floor(door / 1.8));
    const blade = door / (fins + (fins - 1) * 0.7);

    for (let i = 0; i < fins; i++) timber(left + i * blade * 1.7, 0.75, blade, h - 1.5);
  }

  const top = h * 0.2;
  const pane = h * 0.56;

  // The living room has a wide picture window and a narrower side light.
  // Above it the repeated bays read as a private ribbon of bedroom windows.
  if (entrance && width >= 8) {
    const narrow = (width - 2) / 3;

    lights(glazing, top, narrow, pane);
    lights(glazing + narrow + 2, top, 2 * narrow, pane);
  } else {
    const { pane: bay, panes } = lights(glazing, top, width, pane, width >= 34 ? 3 : 2);

    if (physicalBlades) {
      // Carry the dark frame across the whole opening. Keep the 2 mm posts
      // intact and inset the engraved faces from the cuts on either side.
      timber(glazing - 1, top - 1.1, width + 2, 0.85);
      timber(glazing - 1, top + pane + 0.25, width + 2, 0.85);
      for (const x of [glazing - 1, glazing + width + 0.25]) timber(x, top - 0.25, 0.75, pane + 0.5);
      for (let i = 1; i < panes; i++) timber(glazing + i * (bay + 2) - 1.75, top - 0.25, 1.5, pane + 0.5);

      return;
    }
  }

  timber(glazing - 0.6, top + pane + 0.75, width + 1.2, 0.8);
}

export function heritage(input: Elevation, frontage = input.w, physicalBlades = false) {
  const wall = elevation(input);

  if (input.style === 3) villa(wall, frontage, physicalBlades);
  else [pavilion, tudor, kyoto][input.style](wall);
}

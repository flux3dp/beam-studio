import paper from 'paper';

import type { Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

import { dimensions } from './catalog';
import { coach } from './coach';
import { busBays, patrolBand } from './profiles';

// Local X increases toward the nose, Y down from the roof. Leave the space
// around the roof/floor tenons clear even on the smallest chassis.
export function coachwork(v: Values) {
  const { inset, length: l, stock: t, style, wheel } = v;
  const { cab, crown, height: h, roofEnd: front, roofStart: rear } = dimensions(v);
  const trim: paper.Path[] = [];
  const windows: paper.Path[] = [];
  const extra: paper.Path[] = [];
  const top = (crown ? 6 : 3) + t;
  const sill = h - 14 - t;
  const belt = sill - 4;
  const base = sill - 7;
  const mid = l / 2;
  const roof = front - rear;
  const land = (x: number, y: number, width: number, height: number, r = 0) => trim.push(rect(x, y, width, height, r));
  const ink = (path: string) => trim.push(contour(path));
  const glass = (x: number, end: number, rake = 0, back = 0, y = top, b = base) => {
    windows.push(contour(`M${x} ${y}H${end}L${end + rake} ${b}H${x - back}`));
  };
  // Leave a rounded mirror housing integral with the front window sill.
  // The narrow border and the reflection are separate open-faced engravings.
  const mirrorGlass = (start: number, end: number, rake: number) => {
    const mirror = end - 8.4 + 0.45 * rake;

    windows.push(
      contour(
        `M${start} ${top}H${end}L${end + rake} ${base}H${mirror + 6}v-5q0 -1.5 -1.5 -1.5h-3q-1.5 0 -1.5 1.5v5H${start}`,
      ),
    );
    ink(`M${mirror + 0.55} ${base - 0.6}v-4.2q0 -1.1 1.1 -1.1h3.1v1H${mirror + 1.6}v3.3h3.7v1`);
    land(mirror + 4.45, base - 4.25, 0.85, 2.1, 0.4);
  };
  const stripe = (x: number, end: number, y: number) => land(x, y, end - x, 1.2, 0.6);
  const handles = (...xs: number[]) => xs.forEach((x) => land(x, base + 1, 4.5, 1.2, 0.6));
  const { outline, panels } = coach(v, dimensions(v));
  const body = contour(outline);
  const peak = mid - l * 0.05;

  if (style === 0) {
    glass(rear + 2, mid - 2, 0, l * 0.112);
    glass(mid + 1, front - 1.5, l * 0.121);

    // Rounded lower door seam, with the pull just below the glass.
    const door = Math.min(l * 0.17, mid - inset - 4);

    handles(mid - door + 2);
    ink(
      `M${mid - door} ${base + 1}V${h - 7}q0 3 3 3h${door * 2 - 6}q3 0 3 -3V${base + 1}h-.78V${h - 7}q0 2.2 -2.22 2.2H${mid - door + 3}q-2.22 0 -2.22 -2.2V${base + 1}`,
    );
    ink(`M4 ${belt + 1.4}L${mid - door - 2} ${belt}l-4 1.6H4`);
    ink(`M${mid + door + 1} ${belt + 0.6}L${l - 6} ${belt + 3}H${mid + door + 1}`);
  } else if (style === 1) {
    glass(rear + 3, front - 3, l * 0.067);
    for (const dy of [-4, -2, 0, 2]) stripe(4, rear - 6, belt + dy + 0.3);
    handles(rear + 3);
    for (const x of [rear + 1, front - 1]) land(x, belt + 3.3, 0.7, h - belt - 7);
    for (let i = -1; i <= 1; i++) land(mid + i * 4 - 1, h - 11, 2, 6, 1);
  } else if (style === 2) {
    const bay = (roof - 3) / 4;

    for (let i = 0; i < 3; i++) windows.push(rect(rear + 3 + bay * i, top, bay - 3, base - top, 2));
    glass(front - bay + 3, front - 2, l * 0.091);
    stripe(4, l - 6, base + 2);

    // Leave a clean counter inside a curling crest between the wheel arches.
    const wave = contour(
      'M-17 1Q-6 -10 1 -5Q3 -3 0 -2Q-5 -5 -6 -2Q-7 1 -2 1Q6 -2 17 0Q9 0 2 3Q-7 6 -10 1Q-11 -1 -9 -2Z',
    );

    wave.scale(Math.min(1.45, (l - 2 * inset - 8) / 34), 1, new paper.Point(0, 0));
    wave.translate(new paper.Point(mid, h - 7.8));
    trim.push(wave);
  } else if (style === 3 || style === 4) {
    const taxi = style === 3;

    glass(rear + 3, peak - 1, 0, l * 0.07);
    glass(peak + 2, front - 3, l * (taxi ? 0.085 : 0.11));
    handles(rear + 2, peak + 3);

    if (taxi) {
      const cells = Math.floor((l - 8) / 2.5);
      const pitch = (l - 8) / cells;

      for (let i = 0; i < cells; i++) land(4 + pitch * i, belt + 0.12 + (i % 2) * 1.8, pitch - 0.1, 1.75);

      const door = Math.min(l * 0.16, mid - inset - 5);

      for (const x of [mid - door, mid + door]) land(x, h - 13, 0.65, 9.5, 0.3);
      land(mid - door + 1, h - 4, door * 2 - 1.5, 0.7, 0.32);
    } else {
      // The unpainted stencil sits in the stripe itself. Centre the field
      // above the axle line and keep both edges clear of the floor sockets.
      const width = Math.min(29, l - 2 * inset - wheel - 1, l * 0.52 - 12);
      const height = (width * 10) / 33;
      const edge = mid - width / 2;
      const right = mid + width / 2;
      const y = belt + 0.3;
      const center = y + Math.max(3, height / 2);
      const lower = Math.min(sill - 0.5, y + height);

      ink(`M4 ${y}H${edge - 8}l2 3H4`);
      ink(`M${edge - 6} ${y}h3l2 3h-3`);

      if (width >= 20) {
        ink(`M${edge - 1.8} ${y}H${edge - 0.15}V${y + height}H${edge - 0.45}`);
        ink(`M${right + 0.15} ${y}H${l - 5}V${lower}H${right + 0.15}`);
      } else {
        ink(`M${right + 0.15} ${y}H${l - 5}v3H${right + 0.15}`);
      }

      const lettering = (flip: boolean) => patrolBand(width, center, flip, mid);

      return { body, extra, lettering, panels, trim, windows };
    }
  } else if (cab) {
    const { left, right, y } = cab;

    glass(left + 2, right - 2, Math.max(-1, (l - right - 17) * 0.52), 0, y + 3 + t, base);
    land(front - 1, 2, 0.8, sill - 3);
    handles(left + 2);

    if (style === 5) {
      const x = front * 0.315;
      const cy = (top + base) / 2;
      const size = Math.min(3.1, (base - top) / 6);

      ink(
        `M${x - size} ${cy - 3 * size}h${2 * size}v${2 * size}h${2 * size}v${2 * size}h${-2 * size}v${2 * size}h${-2 * size}v${-2 * size}h${-2 * size}v${-2 * size}h${2 * size}`,
      );

      // Keep both jambs between the floor mortises. Align the red
      // belt across the door and cab, just above the floor tabs.
      const left = Math.max(front * 0.56, l * 0.24 + 7);
      const right = front - 5;
      const step = h - 3;

      land(left, top, right - left, 0.8);
      for (const x of [left, right - 0.8]) land(x, top + 0.8, 0.8, step - top - 1.6);
      land(left, step - 0.8, right - left, 0.8);
      land(left + 2.4, base - 9, 1.7, 6.5, 0.65);
      land(left + 2.4, step - 3.6, right - left - 4.8, 1.25, 0.5);
      for (const [start, end] of [
        [2, left - 0.2],
        [left + 1, right - 1],
        [right + 0.2, front - 1.2],
        [front, l - 3],
      ]) {
        land(start, belt + 0.22, end - start, 3.35);
      }
      for (const a of [4, front - 8]) land(a, 0.65, 4, 1.65, 0.45);
    } else {
      const left = 5;
      const right = front - 4;

      for (const y of [top, top + 6]) land(left, y, right - left, 1.4);

      const n = Math.floor((right - left - 1) / 5);

      for (let j = 0; j <= n; j++) land(left + (j * (right - left - 1)) / n, top + 1.4, 1, 4.6);
      for (let j = 0; j < 3; j++) {
        const x = left + (j * (right - left)) / 3;

        for (let y = top + 10; y < base + 3; y += 2.3) land(x, y, (right - left) / 3 - 2, 1, 0.4);
      }
      for (let j = -2; j <= 2; j++) ink(`M${mid + 4 * j - 3} ${h - 4}l3 -7h2l-3 7`);
      stripe(front + 2, l - 6, belt + 1);
    }
  } else if (style === 7) {
    const door = l * 0.535;

    mirrorGlass(door + 3, front - 2, Math.max(2, l - front - 16) * 0.72);

    const jamb = l * 0.34;
    const handle = door - 4.8;

    if (v.passenger) {
      for (const i of [0, 1]) windows.push(rect(5 + (i * (door - 5)) / 2, top, (door - 5) / 2 - 3, base - top, 2));
      land(jamb, base + 1, 0.85, h - base - 4);
    } else {
      ink(`M5 ${base}V${top + 3}q0 -3 3 -3H${jamb - 2}v1H9q-3 0 -3 3V${base}`);
      ink(`M${jamb} ${h - 3}V${top + 3}q0 -3 3 -3H${door - 1}v.9H${jamb + 3}q-2.1 0 -2.1 2.1V${h - 3}`);
    }

    if (!v.passenger) land(5, base - 0.9, jamb - 6, 0.9, 0.4);

    stripe(4, jamb - 1.5, base + 2);
    land(1.2, base + 1, 2, 6.5, 0.75);
    land(door + 2, h - 3.7, l * 0.115, 0.8);
    handles(door + 3);
    land(door, top, 0.9, h - top - 3);
    land(handle, base + 1, 1.9, 6.6, 0.75);
    land(jamb + 1.5, h - 9, door - jamb - 2.5, 3);
    land(door + 2, h - 9, l * 0.115, 3);
    land(jamb + 1.5, h - 3.7, door - jamb - 2.5, 0.8);
  } else if (style === 8) {
    land(rear + 6, -crown + 1, roof - 12, 1, 0.5);

    const pillar = l * 0.315;

    glass(rear + 2, pillar, 0, l * 0.058);
    glass(pillar + 3, mid - 1.5);
    mirrorGlass(mid + 1.5, front - 3, l * 0.09);
    handles(pillar + 4, mid + 3);
    stripe(5, l - 5, belt + 2);

    const step = Math.min(16, mid - inset - 7);

    land(mid - 0.4, base + 0.5, 0.8, 4, 0.35);
    land(mid - 0.4, sill - 0.4, 0.8, h - sill - 9.2, 0.35);
    ink(`M${mid - step} ${h - 4}l4 -5h${2 * step - 8}l4 5h-2l-3 -3.5h-${2 * step - 10}l-3 3.5`);
    land(mid - step, h - 3.5, 2 * step, 1.25, 0.5);
    ink(`M5 ${base - 2}h5l-2 4H5`);
    for (const x of [inset, l - inset]) land(x - 5, belt, 10, 1, 0.5);
  } else if (style === 10) {
    const { bays, left, right, short } = busBays(l, l - 2 * inset - wheel - 1);
    const center = (left + right) / 2;
    const leaf = center - left;
    const foot = short ? h - 8.5 - wheel / 2 : h - 3;
    const bottom = Math.min(sill + 8, foot - 3);

    for (const { span, x } of bays) windows.push(rect(x, top, span, base - top, 1.6));
    for (const post of [left, center, right]) land(post - 0.45, top - 1.6, 0.9, foot - top + 1.6);
    for (const x of [left, center]) {
      windows.push(rect(x + 1.5, top, leaf - 3, bottom - top, 0.7));
      for (const y of [top - 1.6, foot - 1]) land(x + 0.55, y, leaf - 1.1, 0.9);
    }
    for (const y of [base + 1, base + 3]) {
      land(5, y, left - 7, 1.15);
      land(right + 2, y, l - right - 8, 1.15);
    }
    // Vents above the rear glazing remain clear of even the largest tyre.
    for (let i = 0; i < 4; i++) land(5 + i * 3, 1, 1.6, 2.8, 0.65);
  } else {
    glass(rear + 2, mid - 7, 0, l * 0.047);
    glass(mid - 4, front - 3, l * 0.116);

    // The plate sits high between the two floor tabs. Shrink only its
    // horizontal span when the user fits oversized tyres on a short car.
    const half = Math.min(7, (l - 2 * inset - wheel - 0.8) / 2);
    const head = base + 1;
    const bottom = head + 14;

    for (const sign of [-1, 1]) {
      const edge = mid + sign * (half - 0.7);

      ink(
        `M${mid + sign * 0.45} ${head}H${mid + sign * half}V${bottom}H${mid + sign * 0.45}v-.7H${edge}V${head + 0.7}H${mid + sign * 0.45}`,
      );
    }
    ink(
      `M${rear + 1} ${base + 1}L${mid - 13} ${belt}l-6 .7L${mid - 8} ${sill + 1}L${mid - 17} ${belt + 3}l3 2L${mid - 20} ${belt + 2}`,
    );
    ink(`M${mid + 8} ${belt + 3}l8 -3H${l - 6}l-4 1.8H${mid + 17}l-5 4`);
    ink(`M${mid - 17} ${h - 8.4}l12 4l-4 -3l22 5H${mid - 11}`);

    const lettering = (flip: boolean) => {
      const seven = contour(`M${mid - 5} ${head + 2}h10v2l-5 8h-3l5 -8h-7`);
      const scale = (half - 1.4) / 5.6;

      seven.scale(flip ? -scale : scale, 1);

      return [seven];
    };

    return { body, extra, lettering, panels, trim, windows };
  }

  return { body, extra, panels, trim, windows };
}

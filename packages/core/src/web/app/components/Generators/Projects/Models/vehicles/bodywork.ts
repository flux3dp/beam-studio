import type paper from 'paper';

import type { Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

import { dimensions } from './catalog';
import { policeWord } from './profiles';

// Local X increases toward the nose, Y down from the roof. Leave the space
// around the roof/floor tenons clear even on the smallest chassis.
export function coachwork(v: Values) {
  const { fit, inset, length: l, stock: t, style, wheel } = v;
  const { cab, crown, height: h, roofEnd: front, roofStart: rear } = dimensions(v);
  const trim: paper.Path[] = [];
  const windows: paper.Path[] = [];
  const extra: paper.Path[] = [];
  const top = 6 + t;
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
  const stripe = (x: number, end: number, y: number) => land(x, y, end - x, 1.2, 0.6);
  const handles = (...xs: number[]) => xs.forEach((x) => land(x, base + 1, 4.5, 1.2, 0.6));
  const start = `M0 ${h - 3}`;
  const tail = `Q0 ${belt} 4 ${belt}`;
  const close = `V${h - 3}L${l - 3} ${h}H3`;
  const end = `H${l - 4}Q${l} ${belt} ${l} ${belt + 4}${close}`;
  let shape = '';
  const peak = mid - l * 0.05;

  if (style === 0) {
    shape = `${start}V${belt + 3}Q0 ${belt - 1} 4 ${belt - 1}L${l * 0.15} ${belt - 4}L${rear} 1Q${rear + 2} 0 ${rear + 5} 0H${front - 4}Q${front} 0 ${front + 4} 3L${l * 0.79} ${belt - 4}L${l - 6} ${belt}Q${l} ${belt + 1} ${l} ${belt + 7}${close}`;
    glass(rear + 3, mid - 2, 0, l * 0.104);
    glass(mid + 1, front - 2, l * 0.115);
    ink(`M4 ${belt + 2}L${mid - 4} ${belt}l-4 3H4`);
    ink(`M${mid} ${belt}L${l - 6} ${belt + 3}H${mid - 4}`);
    for (const x of [-6, 0, 6]) ink(`M${mid + x - 4} ${h - 4}l4 -8h3l-4 8`);
  } else if (style === 1) {
    shape = `${start}V${belt + 3}${tail}H${rear - 4}V${belt + 2}H${rear}V3Q${rear} 0 ${rear + 3} 0H${front}L${front + l * 0.105} ${belt}${end}`;
    glass(rear + 3, front - 3, l * 0.067);
    for (const dy of [0, 1.8]) stripe(4, rear - 6, belt + dy + 0.5);
    handles(rear + 3);
    for (const x of [rear + 1, front - 1]) land(x, belt + 3.3, 0.7, h - belt - 7);
    for (let i = -1; i <= 1; i++) land(mid + i * 4 - 1, h - 11, 2, 6, 1);
  } else if (style === 2) {
    shape = `${start}V8Q0 0 ${rear + 2} 0H${front - 4}Q${front + 3} 0 ${front + 6} 7L${l} ${belt + 1}${close}`;

    const bay = (roof - 3) / 4;

    for (let i = 0; i < 3; i++) windows.push(rect(rear + 3 + bay * i, top, bay - 3, base - top, 2));
    glass(front - bay + 3, front - 2, l * 0.091);
    stripe(4, l - 6, base + 2);
    ink(`M${mid - 14} ${h - 5}q8 -8 15 -4q6 3 13 -1q-5 8 -14 5q-5 -3 -14 0`);
  } else if (style === 3 || style === 4) {
    const taxi = style === 3;

    shape = `${start}V${belt + 3}${tail}H${rear - l * 0.113}L${rear} 0H${front}L${front + l * (taxi ? 0.13 : 0.178)} ${belt - 2}L${l - 4} ${belt}Q${l} ${belt} ${l} ${belt + 5}${close}`;
    glass(rear + 3, peak - 1, 0, l * 0.07);
    glass(peak + 2, front - 3, l * (taxi ? 0.085 : 0.11));
    handles(rear + 2, peak + 3);

    if (taxi) {
      stripe(4, l - 4, belt + 2);
      for (let i = -5; i <= 5; i++) land(mid + i * 3 - 1.4, h - 12 + (i % 2 ? 3 : 0), 2.8, 2.8);
    } else {
      const width = Math.min(34, l - 2 * inset - wheel - 1);
      const size = Math.min(7, (width * 8) / 33);
      const frontOfShield = mid - width / 2 - 2;
      // Two slashes interrupt the belt stripe between the door handles
      // and the floor tabs. Keep the lettering clear of both tyres.
      const slash = mid - 18;

      ink(`M5 ${belt + 0.55}H${slash - 2}l2 2.7H5`);
      for (const dx of [0, 5.2]) ink(`M${slash + dx} ${belt + 0.55}h3l4.5 6.5h-3`);
      ink(`M${slash + 10.5} ${belt + 0.55}H${mid + 9}l-2 4.7H${slash + 14}`);
      ink(`M${mid + 11} ${belt + 0.55}L${l - 6} ${belt + 1}v2H${mid + 10}`);

      if (frontOfShield > inset + wheel / 2 + 5) ink(`M${frontOfShield - 5} ${h - 11}h5v4l-2.5 2l-2.5 -2`);

      const lettering = (flip: boolean) => policeWord(mid, h - 8, flip, size);

      return { body: contour(shape), extra, lettering, trim, windows };
    }
  } else if (cab) {
    const { left, right, tab, y } = cab;

    shape = `${start}V4Q0 0 4 0H${front}V${y}H${right}L${l - 6} ${belt}${end}`;
    extra.push(rect(tab - 3 - fit / 2, y + 3 - fit / 2, 6 + fit, t + fit));
    glass(left + 2, right - 2, Math.max(0, (l - right - 6) * 0.5), 0, y + 6 + t, base);
    land(front - 1, 2, 0.8, sill - 3);
    handles(left + 2);

    if (style === 5) {
      const x = front * 0.315;
      const cy = (top + base) / 2;
      const size = Math.min(3.1, (base - top) / 6);

      ink(
        `M${x - size} ${cy - 3 * size}h${2 * size}v${2 * size}h${2 * size}v${2 * size}h${-2 * size}v${2 * size}h${-2 * size}v${-2 * size}h${-2 * size}v${-2 * size}h${2 * size}`,
      );

      const left = front * 0.56;
      const right = front - 5;

      land(left, top, right - left, 0.7);
      for (const x of [left, right - 0.7]) land(x, top + 0.7, 0.7, base - top - 3);
      land(left, base - 2.3, right - left, 0.7);
      land(left + 2, base - 9, 1.5, 4, 0.4);
      ink(`M3 ${base + 3}H${front * 0.45}l4 -3H${front - 3}v2H${front * 0.45 + 5}l-4 3H3`);
      stripe(left + 1, l - 6, belt + 1);
      for (const a of [5, front - 9]) land(a, 0.65, 5, 1.65, 0.45);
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
    shape = `${start}V9Q0 0 ${rear + 2} 0H${front - 4}Q${front + 2} 0 ${front + 5} 6L${l - 9} ${belt - 2}L${l - 3} ${belt}Q${l} ${belt + 1} ${l} ${belt + 5}${close}`;

    const door = l * 0.535;

    glass(door + 3, front - 2, l * 0.096);

    const jamb = l * 0.34;
    const handle = door - 4.8;

    if (v.passenger) {
      for (const i of [0, 1]) windows.push(rect(5 + (i * (door - 5)) / 2, top, (door - 5) / 2 - 3, base - top, 2));
      land(jamb, base + 1, 0.85, h - base - 4);
    } else {
      ink(`M5 ${base}V${top + 3}q0 -3 3 -3H${jamb - 2}v1H9q-3 0 -3 3V${base}`);
      ink(`M${jamb} ${h - 3}V${top + 3}q0 -3 3 -3H${door - 1}v.9H${jamb + 3}q-2.1 0 -2.1 2.1V${h - 3}`);
    }

    stripe(4, jamb - 1.5, base + 2);
    handles(door + 3);
    land(door, top, 0.9, h - top - 3);
    land(handle, base + 1, 1.9, 6.6, 0.75);
    land(jamb + 1.5, h - 9, door - jamb - 2.5, 3);
    land(door + 2, h - 9, l * 0.115, 3);
    land(jamb + 1.5, h - 3.7, door - jamb - 2.5, 0.8);
  } else if (style === 8) {
    shape = `${start}V${belt + 2}L${rear - 5} 0H${rear + 2}l2 -${crown}H${front - 4}l2 ${crown}H${front}L${front + l * 0.14} ${belt - 3}L${l - 3} ${belt}L${l} ${belt + 6}${close}`;
    land(rear + 6, -crown + 1, roof - 12, 1, 0.5);

    const pillar = l * 0.315;

    glass(rear + 2, pillar, 0, l * 0.058);
    glass(pillar + 3, mid - 1.5);
    glass(mid + 1.5, front - 3, l * 0.09);
    handles(pillar + 4, mid + 3);
    stripe(5, l - 5, belt + 2);
    ink(`M${mid - 14} ${h - 5}h28l-3 2h-22`);
    for (const x of [inset, l - inset]) land(x - 5, belt, 10, 1, 0.5);
  } else if (style === 10) {
    shape = `${start}V6Q0 0 6 0H${front}Q${l - 4} 0 ${l - 3} 7L${l} ${belt + 2}${close}`;

    const pitch = (l - 10) / 6;

    for (let i = 0; i < 6; i++) {
      const x = 5 + i * pitch;

      if (i === 4) {
        for (const dx of [0, pitch / 2]) windows.push(rect(x + dx, top, (pitch - 6) / 2, base - top, 0.7));

        // Carry the two leaf outlines down past the belt. The centre
        // and forward stile resume below the structural floor mortise.
        const rearPost = x - 1.95;
        const middle = x + pitch / 2 - 1.95;
        const frontPost = x + pitch - 1.95;

        land(rearPost, top, 0.9, h - top - 3);
        for (const post of [middle, frontPost]) {
          land(post, top, 0.9, sill - top - 0.7);

          const foot = post + 1 < l - inset - 3.5 || post > l - inset + 3.5 ? h - 3 : h - 11.5;

          land(post, h - 13.4, 0.9, foot - h + 13.4);
        }
        land(rearPost + 1.4, h - 4, middle - rearPost - 2, 0.9);
        land(x, base + 1, pitch / 2 - 3, 1.3);
        land(x + pitch / 2, base + 1, pitch / 2 - 3, 1.3);
      } else {
        windows.push(rect(x, top, pitch - 3, base - top, 1.6));
      }
    }
    for (let i = 0; i < 2; i++) {
      land(5, base + 1 + i * 2, 4 * pitch - 3, 1.15);
      land(5 + 5 * pitch, base + 1 + i * 2, pitch - 1, 1.15);
    }
    for (const f of [0.4, 0.47, 0.54, 0.61]) land(f * l, h - 11, 1.5, 8, 0.6);
    for (const i of [0, 1, 2]) land(4 + i * 3, h - 13, 2, 1, 0.5);
    land(front + 1, 3, l - front - 7, 3, 0.6);
  } else {
    shape = `${start}V${belt}L${rear - 5} 4H${rear - 11}V0H${front}L${l * 0.79} ${belt - 2}L${l - 4} ${belt}L${l} ${belt + 6}${close}`;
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

    return { body: contour(shape), extra, lettering, trim, windows };
  }

  return { body: contour(shape), extra, trim, windows };
}

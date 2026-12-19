import paper from 'paper';
import { Quaternion, Vector3 } from 'three';

import { part } from '../../parts';
import type { Plan, Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

import type { Panel } from './coach';

type Add = (piece: paper.Path, holes: paper.Path[]) => number[];

function decorate(p: Panel, v: Values) {
  const { stock: t, style, width: w } = v;
  const { name, run: d } = p;
  const art: paper.Path[] = [];
  const holes: paper.Path[] = [];
  const mid = w / 2;
  const rail = t + 2.8;
  const clear = w - 2 * rail;
  const line = (x: number, y: number, width: number, height: number, r = 0) => art.push(rect(x, y, width, height, r));

  if (name.endsWith('window')) {
    const a = name === 'Front window' ? 2.6 : 3;
    const b = name === 'Front window' ? d - 4 : d - 3;
    const split = [2, 10].includes(style) && clear >= 18;
    const pane = split ? (clear - 2.6) / 2 : clear;

    for (const side of split ? [0, 1] : [0]) holes.push(rect(a, rail + side * (pane + 2.6), b - a, pane, 1.45));

    if (name === 'Front window') {
      for (const side of [-1, 1]) {
        const y = mid + (side * clear) / 4;

        art.push(contour(`M${b + 1} ${y - clear * 0.18}l1.2 ${clear * 0.33}h.7l-1.2 -${clear * 0.33}`));
      }
    } else {
      line(d - 1.9, mid - 3, 0.9, 6, 0.4);
    }
  } else if (name === 'Bonnet' || name === 'Rear deck') {
    if (style === 11) {
      const { station, width } = pod(v, d);

      for (const side of [-1, 1]) {
        const centre = mid + side * (width / 2 - 4);
        const clearance = v.fit + 0.006;

        holes.push(rect(station - (t + clearance) / 2, centre - 2 - clearance / 2, t + clearance, 4 + clearance));
        line(1.2, mid + side * 4 - 1, station - t / 2 - 2.6, 2, 0.5);
      }
    } else if (style === 0) {
      for (const sign of [-1, 1]) line(0.7, mid + sign * 3 - 1.35, d - 1.4, 2.7, 0.45);
    } else {
      for (const sign of [-1, 1]) {
        const y = mid + sign * (clear / 2 - 1);

        art.push(contour(`M1 ${y}l${d - 2} ${-sign * 2}v${-sign * 0.8}l${2 - d} ${sign * 2}`));
      }

      if (d > 12) for (let i = 0; i < 3; i++) line(1.3 + i * 1.55, mid - 4, 0.8, 8, 0.4);
    }
  } else {
    const head = name === 'Front fascia';
    const radius = Math.min(3.4, clear * 0.185);
    const lamp = head ? 4.9 : d - 5;
    const bulbs = 2;

    for (let i = 0; i < bulbs; i++) {
      const rad = radius;
      const y = rail + rad + ((clear - 2 * rad) * i) / (bulbs - 1);

      if (head && [0, 2, 3].includes(style)) {
        const core = rad * 0.67;

        for (const side of [-1, 1]) {
          const arc = Number(side === 1);

          art.push(
            contour(
              `M${lamp - rad} ${y + side * 0.12}a${rad} ${rad} 0 0 ${arc} ${2 * rad} 0H${lamp + core}a${core} ${core} 0 0 ${1 - arc} ${-2 * core} 0`,
            ),
          );
        }
      } else if (head) {
        line(lamp - rad, y - rad, 1, rad * 2, 0.4);
        line(lamp + rad - 1, y - rad, 1, rad * 2, 0.4);
        for (const dir of [-1, 1]) line(lamp - rad + 1, y + dir * (rad - 0.47) - 0.4, rad * 2 - 2, 0.8, 0.2);
      } else {
        line(lamp - rad, y - rad, rad * 2, rad * 2, 0.8);
      }
    }

    const inner = clear - radius * 4 - 2;

    if (head) {
      {
        const vertical = [3, 8].includes(style);

        if (vertical) {
          const n = Math.max(3, Math.floor(inner / 1.7));

          for (let i = 0; i < n; i++) line(2, mid - inner / 2 + (i * inner) / n, 6, (inner / n) * 0.62, 0.35);
        } else {
          for (let i = 0; i < 4; i++) line(2 + i * 1.65, mid - inner / 2, 1.05, inner, 0.4);
        }
      }
      line(d - 6.8, rail, 2.7, clear, 1.25);
      line(d - 2.5, t, 0.9, w - 2 * t, 0.45);
    } else {
      line(1.65, t, 1.1, w - 2 * t, 0.5);

      const plate = Math.max(4, Math.min(12, inner));

      line(d - 7, mid - plate / 2, 4, plate, 0.6);

      if (d > 25) {
        const bay = (clear - 3) / 2;

        for (let j = 0; j < 2; j++) {
          const y = rail + j * (bay + 3);

          line(6, y, d - 17, bay, 1.6);
        }
        line(4, mid - 0.4, d - 14, 0.8);
      } else {
        line(4.3, rail, 0.85, clear, 0.4);
      }
    }
  }

  return { art, holes };
}

// The light bar sits normal to the sloped bonnet. The same local
// station determines its tab centres and both receiving sockets.
function pod(v: Values, d: number) {
  return { station: d - 3 - v.stock / 2, width: Math.min(32, v.width - 2 * v.stock - 2) };
}

// The keyed rim closes the shell without covering the axle bores.
// Position belongs to the cut blank's centre, not the engraved aperture.
export function closeBody(
  v: Values,
  height: number,
  panels: Panel[],
  parts: NonNullable<Plan['parts']>,
  marks: paper.Path[],
  add: Add,
  color: string,
) {
  const { fit, length: l, stock: t, wheel, width: w } = v;
  let y = 500;

  for (const panel of panels) {
    const { angle, key, name, run, x, y: drop } = panel;
    // The mesh importer projects the rotated perimeter on a 1 µm grid.
    // Allow 3 µm per end so nominal shoulders meet without crossing.
    const tab = key + fit + 0.006;
    const start = (run - tab) / 2;
    const depth = t + fit;
    const bevel = Math.min(1.7, start - 0.5);
    const body = contour(
      `M0 ${bevel}L${bevel} 0H${start}v${depth}h${tab}v-${depth}H${run - bevel}L${run} ${bevel}V${w - bevel}l-${bevel} ${bevel}H${start + tab}v-${depth}h-${tab}v${depth}H${bevel}L0 ${w - bevel}`,
    );
    const { art, holes } = decorate(panel, v);

    for (const path of [body, ...holes, ...art]) path.translate(new paper.Point(0, y));
    marks.push(...art);

    const c = Math.cos(angle / 2);
    const s = Math.sin(angle / 2);
    const direction = name.startsWith('Front') || name === 'Bonnet' ? 1 : -1;
    const lift = name.endsWith('window') ? 38 : name.endsWith('fascia') ? 0 : 16;

    parts.push({
      ...part(name, add(body, holes), t, [x - l / 2, 0, wheel / 2 - 7.5 + height - drop], [0, s || 0, 0, c]),
      color,
      spread: [direction * (lift === 0 ? 48 : lift === 16 ? 34 : 24), 0, lift],
    });
    y += w + 3;

    if (name === 'Bonnet' && v.style === 11) {
      const { station, width } = pod(v, run);
      const pitch = width / 4;
      const domes = `q${pitch / 2} -3 ${pitch} 0`.repeat(4);
      const bar = contour(`M0 0V-6${domes}V0h-2v${t}h-4v-${t}H6v${t}h-4v-${t}`);

      bar.translate(new paper.Point(0, y + 7.5));
      for (let i = 0; i < 4; i++) {
        const lamp = new paper.Path.Circle({
          center: [(i + 0.5) * pitch, y + 3.65],
          insert: false,
          radius: Math.min(pitch / 2 - 0.55, 2.85),
        });

        marks.push(lamp);
      }

      const rot = new Quaternion(0, s, 0, c);
      const pos = new Vector3(station - run / 2, 0, 3.752).applyQuaternion(rot);
      const q = rot.multiply(new Quaternion(0.5, 0.5, 0.5, 0.5));

      parts.push({
        ...part(
          'Rally lights',
          add(bar, []),
          t,
          [x - l / 2 + pos.x, 0, wheel / 2 - 7.5 + height - drop + pos.z],
          [q.x, q.y, q.z, q.w],
        ),
        color: '#393430',
        engravingColor: '#ffdc92',
        spread: [44, 0, 33],
      });
      y += 7.5 + t + 3;
    }
  }
}

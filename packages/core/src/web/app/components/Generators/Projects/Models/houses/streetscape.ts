import type { Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

import type { Elevation } from './elevation';

export function streetscape(input: Elevation, values: Values, crown: number, ridge: number) {
  const { art, face, h, level, openings, peak, style, w, x } = input;
  const firstOpening = openings.length;
  const firstMark = art.length;
  let garage: null | { bottom: number; left: number; right: number; top: number } = null;
  const mid = x + w / 2;
  const front = face === 'front';
  const side = face === 'left' || face === 'right';
  const door = front && !level;
  const line = (left: number, top: number, width: number, height = 0.48) => art.push(rect(left, top, width, height));
  const band = (cx: number, top: number, width: number, height = 0.48) => line(cx - width / 2, top, width, height);
  const jamb = (cx: number, top: number, width: number, height: number, size = 0.6) => {
    for (const sign of [-1, 1]) line(cx + (sign * width) / 2 - size / 2, top, size, height);
  };

  function sash(cx: number, span: number, top: number, height: number, shutter = false) {
    const wid = Math.min(Math.max(2.3, span), 2 * (Math.min(cx - x, x + w - cx) - 2.1));
    const rows = style === 6 && height >= 12 ? 3 : height >= 8 ? 2 : 1;
    const pane = (height + 2) / rows - 2;
    const half = wid >= 7 ? (wid - 2) / 2 : wid;

    for (const left of wid >= 7 ? [cx - wid / 2, cx + 1] : [cx - wid / 2]) {
      for (let row = 0; row < rows; row++) openings.push(rect(left, top + row * (pane + 2), half, pane));
    }
    band(cx, top - 1.4, wid + 2.1, 0.8);
    jamb(cx, top - 0.6, wid + 1.4, height + 1.2, 0.52);
    band(cx, top + height + 0.6, wid + 2.6, 0.85);

    if (shutter) {
      const sw = Math.min(wid * 0.3, 2.8);

      for (const sign of [-1, 1]) {
        const center = cx + sign * (wid / 2 + sw / 2 + 1.35);
        const count = Math.floor(height / 1.15);

        band(center, top, sw, 0.65);
        band(center, top + height - 0.65, sw, 0.65);
        for (let i = 1; i < count; i++) band(center, top + (i * height) / count - 0.36, sw, 0.72);
      }
    }
  }
  function portal(cx: number, wid: number, fan: boolean) {
    const foot = h - 2;
    const top = h * (style === 7 ? 0.415 : style === 4 ? 0.26 : 0.33);
    const radius = Math.min(wid * 0.46, top - 2.2);
    const left = cx - wid / 2;
    const high = foot - top;

    jamb(cx, top, wid + 0.8, high, 0.8);
    band(cx, top, wid + 2, 1);
    band(cx, foot, wid + 2, 1);

    if (fan) {
      const ring = (r: number) => `a${r} ${r} 0 0 1 ${2 * r} 0`;

      art.push(
        contour(
          `M${cx - radius} ${top - 0.6}${ring(radius)}h.7a${radius + 0.7} ${radius + 0.7} 0 0 0 ${-2 * radius - 1.4} 0`,
        ),
      );
      for (let k = -1; k <= 1; k++) {
        art.push(
          contour(`M${cx} ${top - 0.6}l${k * radius * 0.7} ${-radius * (k ? 0.7 : 1)}h.55L${cx + 0.55} ${top - 0.6}`),
        );
      }
    } else {
      band(cx, top - 1.1, wid + 3, 0.65);
    }

    const gap = wid >= 8 ? 1.5 : 1;

    for (const sign of [-1, 1]) {
      const x0 = sign < 0 ? left + gap : cx + gap / 2;
      const d = wid / 2 - 1.5 * gap;

      if (style === 4 || style === 6) {
        const lite = high * 0.32;

        line(x0, top + 1.6, d, lite - 1.6);
        line(x0, top + lite + 1.2, d, high - lite - 2.4);
      } else {
        for (const dy of [0, 0.5]) {
          const y = top + high * dy + 1.5;
          const size = high * 0.5 - 2.3;

          if (d < 2) {
            line(x0, y, d, size);
          } else {
            line(x0, y, d);
            line(x0, y + size - 0.48, d);
            jamb(x0 + d / 2, y + 0.48, d - 0.48, size - 0.96, 0.48);
          }
        }
      }
    }
  }

  if (style === 4) {
    const center = mid + ridge;

    if (peak) {
      const vent = Math.min(8, peak * 0.38);
      const top = -peak * 0.49;

      band(center, top - 0.65, vent + 1.5, 0.6);
      band(center, top + vent * 0.8, vent + 1.5, 0.6);
      jamb(center, top, vent, vent * 0.8);

      const rows = vent >= 7.9 ? 2 : 1;
      const light = (vent * 0.8 - 0.2 - (rows - 1) * 2.05) / rows;

      for (let i = 0; i < rows; i++) {
        openings.push(rect(center - vent / 2 + 0.7, top + 0.1 + i * (light + 2.05), vent - 1.4, light));
      }

      // The garage-side rake is shallower. Mirror the two slopes at the
      // rear gable and land both brackets directly against the tie beam.
      const beam = -peak * 0.62;
      const stroke = Math.min(1.25, peak * 0.075);
      const ridgeY = -peak * 0.91;
      const leftRun = peak * (front ? 0.98 : 1.32);
      const rightRun = peak * (front ? 1.32 : 0.98);
      const toe = -peak * 0.175;
      const runAtBeam = (beam - ridgeY - stroke) / (toe - ridgeY);
      const a = leftRun * runAtBeam;
      const b = rightRun * runAtBeam;

      art.push(
        contour(
          `M${center - leftRun} ${toe}L${center} ${ridgeY}L${center + rightRun} ${toe}v${stroke}L${center} ${ridgeY + stroke}L${center - leftRun} ${toe + stroke}`,
        ),
      );
      line(center - a, beam, a + b, stroke);
      line(center - stroke / 2, ridgeY + stroke * 1.45, stroke, beam - ridgeY - stroke * 1.45);
      for (const sign of [-1, 1]) {
        const seat = center + sign * ((sign < 0 ? a : b) - stroke / 2);

        line(seat - stroke / 2, beam + stroke, stroke, peak * 0.16);
      }
    }

    if (door) {
      const main = mid - 0.18 * values.width;
      const right = x + w - 2;
      const size = Math.min(values.width * 0.29, right - values.width * 0.64);
      const cx = right - size / 2;
      const high = h * 0.72;
      const y = h - high - 2;
      const doorWidth = Math.min(values.width * 0.098, 12);

      portal(main, doorWidth, false);

      for (const dir of [-1, 1]) {
        const center = Math.max(x + 3.6, main + dir * values.width * 0.17);

        sash(center, Math.min(12, values.width * 0.107), h * 0.33, h * 0.34);
      }

      garage = { bottom: h, left: cx - size / 2 - 1.2, right: cx + size / 2 + 1.2, top: y - 1.2 };
      band(cx, y - 1, size + 2.4, 1.05);
      jamb(cx, y, size + 1.4, high, 0.9);

      const bays = Math.min(4, Math.floor((size - 1) / 4));
      const pitch = (size - 1) / bays;
      const stripe = high * 0.19;

      for (let i = 0; i < bays; i++) {
        const a = cx - size / 2 + 0.5 + i * pitch;

        openings.push(rect(a + 1, y + 1.1, pitch - 2, stripe));
      }
      for (let j = 0; j < 3; j++) band(cx, y + stripe + 2 + (j * (high - stripe - 2)) / 3, size, 0.58);
      band(cx, h - 2, size + 1.8, 0.65);
    } else {
      const bays = side ? 2 : 3;

      for (let i = 0; i < bays; i++) {
        sash(x + (w * (i + 0.5)) / bays, Math.min((w / bays) * 0.48, 12), h * 0.23, h * 0.5);
      }
    }

    // Fine clapboard returns stop at the casings.
    for (let v = 2.1; v < h - 1; v += 3.8) {
      let cursor = x + 0.6;
      const obstacles = [...openings.slice(firstOpening), ...art.slice(firstMark)]
        .map(({ bounds: b }) => ({ bottom: b.bottom, left: b.left, right: b.right, top: b.top }))
        .filter((b) => b.top < v + 1 && b.bottom > v - 0.6);

      if (garage && garage.top < v + 1) obstacles.push(garage);

      for (const box of obstacles.sort((a, b) => a.left - b.left)) {
        if (box.left - cursor > 3.5) line(cursor, v, box.left - cursor - 0.6, 0.32);

        cursor = Math.max(cursor, box.right + 0.6);
      }

      if (x + w - cursor > 3.5) line(cursor, v, x + w - cursor - 0.6, 0.32);
    }
  } else if (style === 5) {
    const count = side ? 2 : w >= 63 ? 5 : 3;

    for (let i = 0; i < count; i++) {
      const center = x + (w * (i + 0.5)) / count;
      const span = Math.min(11, (w / count) * 0.43);

      if (door && i === (count - 1) / 2) portal(center, Math.max(6, Math.min(13, (w / count) * 0.7)), true);
      else sash(center, span, h * 0.22, h * 0.55, !side && w / count >= 11.5);
    }

    if (door) {
      const length = (w - w / count) / 2 - 0.5;

      line(x + 0.5, h * 0.09, length, 0.7);
      line(x + w - 0.5 - length, h * 0.09, length, 0.7);
    } else {
      band(mid, h * 0.09, w - 1, 0.7);
    }

    if (peak) for (let i = 0; i < 3; i++) band(mid, -peak * 0.52 + i * peak * 0.12, w * 0.14, 0.5);
  } else if (style === 6) {
    const bays = door ? 3 : 2;
    const pitch = w / bays;

    for (let i = 0; i < bays; i++) {
      const cx = x + pitch * (i + 0.5);

      if (door && i === 1) {
        const opening = Math.min(12, pitch * 0.68);

        portal(cx, opening, false);
        band(cx, h * 0.33 - 2.25, opening + 2, 1.15);
      } else {
        const top = h * 0.21;
        const span = Math.min(14, pitch * 0.52);

        sash(cx, span, top, h * 0.59);

        const reach = Math.min(span / 2 + 1, pitch / 2 - 0.6);

        // The keystone projects above two splayed stone shoulders.
        art.push(contour(`M${cx - 1.45} ${top - 3.8}h2.9l-.5 2.4h-1.9`));
        for (const dir of [-1, 1]) {
          art.push(
            contour(`M${cx + dir * 1.75} ${top - 3.2}H${cx + dir * reach}l${-dir * 0.45} 1.8H${cx + dir * 1.35}`),
          );
        }
      }
    }

    if (crown) {
      const width = values.width;
      // Keep the attic glazing above the roof plate, between the stepped shoulders.
      const high = crown * 0.38;
      const top = -crown * 0.65;

      sash(mid, Math.min(11, width * 0.17), top, high);
      for (let i = 0; i < 9; i++) {
        const height = values.stock + 2.5 + ((crown - values.stock - 2.5) * Math.min(i, 8 - i)) / 4;

        band(((i + 0.5) * width) / 9, -height + 0.38, width / 9 - 0.55, 1.5);
      }
    }

    for (let i = 0; i < Math.floor(h / 3); i++) {
      if (door && pitch < 15 && i > 0 && 1 + i * 3 < h * 0.86) continue;

      const len = Math.min(pitch * 0.18 - 0.6, i % 2 ? 2.5 : 4);

      jamb(mid, 1 + i * 3, w - len - 1.2, 0.48, len);
    }
    band(mid, h - 1, w - 1, 0.8);
  } else {
    if (door) portal(mid, Math.min(w * 0.19, 13), false);

    const spacing = front ? (values.width - 8) / 3 : w * 0.22;

    for (const sign of [-1, 1]) {
      const span = Math.min(11, w * (front ? 0.115 : 0.17));
      const cx = mid + sign * Math.min(spacing, w / 2 - span / 2 - 2.2);

      sash(cx, span, h * 0.48, h * 0.32);
    }

    if (!door) for (let i = 1; i <= 5; i++) band(mid, h * 0.18 + i * 1.4, Math.min(6, w * 0.14));

    if (peak) band(mid, -peak * 0.33, w * 0.32, 1);
  }
}

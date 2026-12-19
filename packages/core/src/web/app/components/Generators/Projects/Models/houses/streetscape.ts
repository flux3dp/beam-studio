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
    const split = height >= 8;
    const pane = split ? (height - 2) / 2 : height;
    const half = wid >= 7 ? (wid - 2) / 2 : wid;

    for (const left of wid >= 7 ? [cx - wid / 2, cx + 1] : [cx - wid / 2]) {
      openings.push(rect(left, top, half, pane));

      if (split) openings.push(rect(left, top + pane + 2, half, pane));
    }
    band(cx, top - 1.4, wid + 2.1, 0.8);
    jamb(cx, top - 0.6, wid + 1.4, height + 1.2, 0.52);
    band(cx, top + height + 0.6, wid + 2.6, 0.85);

    if (shutter) {
      const sw = Math.min(wid * 0.3, 2.8);

      jamb(cx, top, wid + sw + 2.6, height, sw);
    }
  }
  function portal(cx: number, wid: number, fan: boolean) {
    const foot = h - 2;
    const top = h * (style === 7 ? 0.43 : 0.33);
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

      for (const dy of [0, 0.5]) line(x0, top + high * dy + 2, d, high * 0.5 - 3);
    }
  }

  if (style === 4) {
    const center = mid + ridge;

    if (peak) {
      for (const sign of [-1, 1]) {
        const len = (w / 2 - sign * ridge) * 0.94;

        art.push(contour(`M${center} ${-peak * 0.78}l${sign * len} ${peak * 0.78}v1L${center} ${-peak * 0.78 + 1}`));
      }
      band(center, -peak * 0.78, 0.85, peak * 0.18);
      for (let i = 0; i < 3; i++) band(center, -peak * 0.44 + i * peak * 0.11, w * 0.1, 0.55);
      band(mid, 0, w - 0.5, 1);
    }

    if (door) {
      const main = mid - 0.235 * values.width;
      const cx = mid + 0.235 * w;
      const size = w * 0.4;
      const high = h * 0.7;
      const y = h - high - 2;
      const doorWidth = Math.min(w * 0.143, 12);

      portal(main, doorWidth, false);

      if (w >= 52) {
        const clear = Math.min(4, w * 0.062);

        for (const dir of [-1, 1]) {
          const center = main + dir * (doorWidth / 2 + clear / 2 + 2.1);

          sash(center, clear, h * 0.31, h * 0.45);
        }
      }

      garage = { bottom: h, left: cx - size / 2 - 1.2, right: cx + size / 2 + 1.2, top: y - 1.2 };
      band(cx, y - 1, size + 2.4, 1.05);
      jamb(cx, y, size + 1.4, high, 0.9);

      const bays = size > 20 ? 4 : 3;
      const pitch = (size - 1) / bays;
      const stripe = Math.max(2.1, high * 0.19);

      for (let i = 0; i < bays; i++) {
        const a = cx - size / 2 + 0.5 + i * pitch;

        openings.push(rect(a + 1, y + 1.1, pitch - 2, stripe));
        for (let j = 0; j < 3; j++) {
          const row = (high - stripe - 2) / 3;
          const top = y + stripe + 2 + row * j;

          line(a + 0.4, top, pitch - 0.8);
          line(a + 0.4, top, 0.42, row - 0.6);
          line(a + pitch - 0.82, top, 0.42, row - 0.6);
          line(a + 0.4, top + row - 1, pitch - 0.8);
        }
      }
      band(cx, h - 2, size + 1.8, 0.65);
    } else {
      const bays = side ? 2 : 3;

      for (let i = 0; i < bays; i++) {
        sash(x + (w * (i + 0.5)) / bays, Math.min((w / bays) * 0.48, 12), h * 0.23, h * 0.5);
      }
    }

    // Fine clapboard returns stop at the casings.
    for (let v = 2.1; v < h - 1; v += 3.1) {
      let cursor = x + 0.6;
      const obstacles = [...openings.slice(firstOpening), ...art.slice(firstMark)]
        .map(({ bounds: b }) => ({ bottom: b.bottom, left: b.left, right: b.right, top: b.top }))
        .filter((b) => b.top < v + 1 && b.bottom > v - 0.6);

      if (garage && garage.top < v + 1) obstacles.push(garage);

      for (const box of obstacles.sort((a, b) => a.left - b.left)) {
        if (box.left - cursor > 2) line(cursor, v, box.left - cursor - 0.6, 0.32);

        cursor = Math.max(cursor, box.right + 0.6);
      }

      if (x + w - cursor > 2) line(cursor, v, x + w - cursor - 0.6, 0.32);
    }
  } else if (style === 5) {
    const count = side ? 2 : w >= 63 ? 5 : 3;

    for (let i = 0; i < count; i++) {
      const center = x + (w * (i + 0.5)) / count;
      const span = Math.min(11, (w / count) * 0.43);

      if (door && i === (count - 1) / 2) portal(center, Math.max(6, Math.min(13, (w / count) * 0.7)), true);
      else sash(center, span, h * 0.22, h * 0.55, !side && w / count >= 13);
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
        portal(cx, Math.min(12, pitch * 0.68), false);
      } else {
        const top = h * 0.21;
        const span = Math.min(14, pitch * 0.52);

        sash(cx, span, top, h * 0.59);
        art.push(contour(`M${cx - 1.45} ${top - 3.4}h2.9l-.5 2.7h-1.9`));
      }
    }

    if (crown) {
      const width = values.width;
      const high = crown * 0.37;
      const top = -crown * 0.715;
      // A shuttered attic vent leaves the roof slot and its crossbar intact.
      const vent = Math.min(10, w * 0.16);

      band(mid, top - 1, vent + 1.8, 0.7);
      band(mid, top + high + 0.35, vent + 2.2, 0.8);
      jamb(mid, top, vent, 0.95 * high, 0.6);
      for (let dy = 0.5; dy < high - 0.65; dy += 1.45) band(mid, top + dy, vent - 1.7, 0.72);
      for (let i = 0; i < 9; i++) {
        const height = values.stock + 2.5 + ((crown - values.stock - 2.5) * Math.min(i, 8 - i)) / 4;

        band(((i + 0.5) * width) / 9, -height + 0.75, width / 9 - 0.65, 0.65);
      }
    }

    for (let i = 0; i < Math.floor(h / 3); i++) {
      if (door && pitch < 15 && i > 0 && 1 + i * 3 < h * 0.86) continue;

      const len = Math.min(pitch * 0.18 - 0.6, i % 2 ? 2.5 : 4);

      jamb(mid, 1 + i * 3, w - len - 1.2, 0.48, len);
    }
    band(mid, h - 1, w - 1, 0.8);
  } else {
    if (door) portal(mid, Math.min(w * 0.19, 13), true);

    const spacing = front ? (values.width - 8) / 3 : w * 0.22;

    for (const sign of [-1, 1]) {
      const span = Math.min(11, w * (front ? 0.115 : 0.17));
      const cx = mid + sign * Math.min(spacing, w / 2 - span / 2 - 2.2);
      const r = span / 2;
      const y = h * 0.49;
      const b = h * 0.76;

      openings.push(contour(`M${cx - r} ${b}V${y}a${r} ${r} 0 0 1 ${span} 0V${b}`));
      band(cx, b + 0.7, span + 2, 0.7);
    }

    if (!door) for (let i = 1; i <= 5; i++) band(mid, h * 0.18 + i * 1.4, Math.min(6, w * 0.14));

    if (peak) band(mid, -peak * 0.33, w * 0.32, 1);
  }
}

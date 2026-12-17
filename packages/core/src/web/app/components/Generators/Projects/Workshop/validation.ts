import type { Check, Values } from '../types';

export const dims = ({ angle, cable, fit, mode, phone, stock, width }: Values) => {
  const rad = (angle * Math.PI) / 180;
  const tilt = Math.PI / 2 - rad;
  const rear = width * (mode === 2 ? 0.46 : mode === 3 ? 0.74 : 0.65);
  // Cut and position the joint on Assembly Lab's 0.001 mm contour grid. A zero-clearance
  // shelf otherwise crosses the rounded edge of its slot by a fraction of a micron.
  const rise = Math.round(rear * Math.cos(rad) * 1000) / 1000;
  const seat = rise + stock / 2;
  const behind = rise * Math.tan(rad);
  const front = stock + phone + 4;
  const shelf = width - 2 * Math.max(6, 1.4 * stock);
  const notch = mode === 1 ? cable : 0;

  return { behind, front, notch, rad, seat, shelf, slot: stock + fit, tilt };
};

export const standCheck: Check = (v) => {
  if (!v.mode) {
    if (v.phone < 5 || v.phone > 20) {
      return {
        key: 'phone',
        message: [
          'The cradle accepts 5–20 mm. Choose the two-piece stand for other sizes.',
          '雙側架適用 5–20 mm。其他厚度請改用雙片插合架。',
        ],
      };
    }

    return;
  }

  const { notch, seat, shelf, slot } = dims(v);

  if (notch && notch < v.plug) {
    const diff = +(v.plug - notch).toFixed(2);

    return {
      key: 'cable',
      message: [`Widen the cable opening by at least ${diff} mm.`, `走線口比接頭窄 ${diff} mm，請加寬。`],
    };
  }

  if (shelf - notch < Math.max(12, 3 * v.stock)) {
    return {
      key: 'width',
      message: ['Widen the stand or narrow the cable opening.', '承托兩側不足，請加寬架身或縮小走線口。'],
    };
  }

  if (seat - slot / 2 < Math.max(3, v.stock)) {
    return {
      key: 'angle',
      message: ['Reduce the angle to leave material below the slot.', '插槽太靠近底邊，請減小角度。'],
    };
  }

  if (seat + slot / 2 + 12 > v.height) {
    return {
      key: 'height',
      message: ['Increase the back height above the slot.', '插槽上方支撐不足，請增加靠背高度。'],
    };
  }
};

export const houseCheck: Check = ({ depth, lamp, mode, stock, width, windows }) => {
  const interval = (depth - 2 * stock) / windows;

  if (interval - 2 * Math.max(2, stock * 0.7) < 4 - 1e-9) {
    return {
      key: 'windows',
      message: ['Use fewer windows or increase the house depth.', '窗間木料不足，請減少窗數或增加屋深。'],
    };
  }

  if (mode && lamp + 6 > Math.min(width, depth) - 2 * stock) {
    return {
      key: 'lamp',
      message: [
        'Leave at least 3 mm between the socket opening and each wall.',
        '燈座開口與每片牆面之間需至少留 3 mm。',
      ],
    };
  }
};

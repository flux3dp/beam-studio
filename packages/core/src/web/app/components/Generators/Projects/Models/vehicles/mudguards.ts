import type { Values } from '../../types';

// Flat shoulders sit above and clear of the turning wheels. On a short
// laminated body the tyre does not scale with the side windows.
export function mudguards(v: Values) {
  const count = [0, 1, 8, 11].includes(v.style) && v.wheel <= 30 && (!v.construction || v.length >= 105) ? 4 : 0;
  const inner = v.wheel / 2 + 1.5;
  const outer = inner + 3;
  const y = outer * 0.5;
  const x = outer * Math.sqrt(0.75);
  const a = inner * Math.sqrt(0.75);
  const b = inner * 0.5;
  const area = 2 * x * (outer - b) * count;
  const path = `M${-x} ${-y}A${outer} ${outer} 0 0 1 ${x} ${-y}L${a} ${-b}A${inner} ${inner} 0 0 0 ${-a} ${-b}`;

  return { area, count, path, z: (outer + b) / 2 };
}

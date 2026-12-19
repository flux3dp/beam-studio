import { mm } from './labels';
import type { Axis, Request } from './types';

export interface Form {
  auto: boolean;
  axis: Axis;
  depth: string;
  diameter: string;
  file: File | null;
  height: string;
  holes: 'none' | 'pair' | 'pin';
  scale?: number;
  spacing: string;
  thickness: string;
  unit: 'in' | 'mm' | null;
  width: string;
  x: string;
  y: string;
}

export const defaults = (bed: [number, number]): Form => ({
  auto: true,
  axis: 'Z',
  depth: String(bed[1]),
  diameter: '3',
  file: null,
  height: '60',
  holes: 'pin',
  spacing: '10',
  thickness: '3',
  unit: 'mm',
  width: String(bed[0]),
  x: '0',
  y: '0',
});

export const limits = (bed: [number, number]) => ({
  depth: [1, bed[1]],
  diameter: [0.5, 20],
  height: [0.1, 2400],
  spacing: [1, 1000],
  thickness: [0.1, 30],
  width: [1, bed[0]],
  x: [-1000, 1000],
  y: [-1000, 1000],
});

export type Field = keyof ReturnType<typeof limits>;

const read = (raw: string) => {
  const value = raw.trim().replace(',', '.');

  return /^[+-]?(?:\d+\.?\d{0,3}|\.\d{1,3})$/.test(value) ? Number(value) : Number.NaN;
};

export function parse(form: Form, bed: [number, number]) {
  const invalid = new Set<Field>();
  const ranges = limits(bed);
  const parseField = (key: Field) => {
    const n = read(form[key]);
    const [min, max] = ranges[key];

    if (!Number.isFinite(n) || n < min || n > max) invalid.add(key);

    return n;
  };
  const { axis, file, holes, unit } = form;
  const settings: Request['settings'] = {
    axis,
    bed: [parseField('width'), parseField('depth')],
    diameter: holes === 'none' ? 0 : parseField('diameter'),
    height: form.height.trim() === '' ? null : parseField('height'),
    offsets: holes === 'none' || form.auto ? null : [parseField('x'), parseField('y')],
    spacing: holes === 'pair' ? parseField('spacing') : 0,
    thickness: parseField('thickness'),
    unit: unit ?? 'mm',
  };

  return { invalid, ranges, request: invalid.size || !unit ? null : { file, settings } };
}

export function nextHeight({ height, scale }: Form, current: number, next: number) {
  if (!height.trim()) return { height, scale: undefined };

  // Reuse the scale of the last typed height. Converting from a rounded field
  // on every switch can cross the half-layer threshold on the return trip.
  const ratio = scale ?? read(height) / current;

  return { height: String(mm(ratio * next)), scale: ratio };
}

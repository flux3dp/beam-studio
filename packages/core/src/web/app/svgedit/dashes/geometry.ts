import paper from 'paper';

import { cuttingPattern } from './pattern';

/** SVG geometry's defined starting vertex matters for the phase of a closed outline. */
export function shapePath(elem: Element, rendered?: CSSStyleDeclaration): string {
  const inline = rendered ?? (elem.hasAttribute('style') ? (elem as SVGElement).style : undefined);
  const n = (key: string) => {
    const override = inline?.getPropertyValue(key);
    const raw = override || elem.getAttribute(key)?.trim();

    if (!raw || raw === 'auto') return 0;

    if (raw.endsWith('%') && elem.isConnected) {
      if (rendered && elem.tagName === 'rect' && (key === 'x' || key === 'y' || key === 'width' || key === 'height')) {
        return (elem as SVGRectElement).getBBox()[key];
      }

      const length = (elem as unknown as Record<string, SVGAnimatedLength>)[key];

      if (length && !override) return length.baseVal.value;
    }

    const value = Number(raw);

    if (Number.isFinite(value)) return value;

    if (raw.endsWith('px')) return Number(raw.slice(0, -2));

    // A CSS override is not reflected in baseVal. Only use resolved, absolute
    // values here; never silently substitute a different attribute geometry.
    if (override) {
      const resolved = elem.isConnected && getComputedStyle(elem).getPropertyValue(key);

      return resolved && resolved.endsWith('px') ? Number.parseFloat(resolved) : Number.NaN;
    }

    // Detached shapes have no viewport. Only resolve absolute CSS lengths.
    if (!/^(?:[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(?:mm|cm|in|pt|pc|q)$/i.test(raw)) return Number.NaN;

    return (elem as unknown as Record<string, SVGAnimatedLength>)[key]?.baseVal?.value ?? Number.NaN;
  };
  const { tagName } = elem;

  if (tagName === 'path') {
    const path = inline?.getPropertyValue('d');

    if (!path) return elem.getAttribute('d') || '';

    return /^path\(\s*(["'])([Mm][MmZzLlHhVvCcSsQqTtAa0-9eE.+,\s-]+)\1\s*\)$/.exec(path)?.[2] ?? '';
  }

  if (tagName === 'line') return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`;

  if (tagName === 'polygon' || tagName === 'polyline') {
    const points = elem.getAttribute('points')?.trim();

    return points ? `M${points}${tagName === 'polygon' ? 'Z' : ''}` : '';
  }

  const radius = (key: 'rx' | 'ry') => {
    const raw = inline?.getPropertyValue(key) || elem.getAttribute(key);

    return raw && raw !== 'auto' ? n(key) : n(key === 'rx' ? 'ry' : 'rx');
  };

  if (tagName === 'rect') {
    const x = n('x');
    const y = n('y');
    const w = n('width');
    const h = n('height');
    const rx = Math.min(radius('rx'), w / 2);
    const ry = Math.min(radius('ry'), h / 2);

    if (w <= 0 || h <= 0 || !Number.isFinite(x + y + w + h + rx + ry)) return '';

    if (!rx || !ry) return `M${x} ${y}h${w}v${h}h${-w}Z`;

    const arc = `a${rx} ${ry} 0 0 1 `;

    return `M${x + rx} ${y}h${w - 2 * rx}${arc}${rx} ${ry}v${h - 2 * ry}${arc}${-rx} ${ry}h${2 * rx - w}${arc}${-rx} ${-ry}v${2 * ry - h}${arc}${rx} ${-ry}Z`;
  }

  const cx = n('cx');
  const cy = n('cy');
  const rx = tagName === 'circle' ? n('r') : radius('rx');
  const ry = tagName === 'circle' ? n('r') : radius('ry');

  return rx > 0 && ry > 0 ? `M${cx + rx} ${cy}a${rx} ${ry} 0 1 1 ${-2 * rx} 0a${rx} ${ry} 0 1 1 ${2 * rx} 0Z` : '';
}

/** Compose SVG transform lists without consolidating (and mutating) the editor's transforms. */
export function elementMatrix(elem: Element, parent: paper.Matrix): paper.Matrix {
  const list = (elem as SVGGraphicsElement).transform?.baseVal;
  const matrix = parent.clone();

  for (let i = 0; list && i < list.numberOfItems; i += 1) {
    const { a, b, c, d, e, f } = list.getItem(i).matrix;

    matrix.append(new paper.Matrix(a, b, c, d, e, f));
  }

  return matrix;
}

const coordinate = (value: number) => Math.round(value * 1e6) / 1e6;
const point = (p: paper.Point) => `${coordinate(p.x)} ${coordinate(p.y)}`;

export class DashDensityError extends RangeError {
  constructor() {
    super();
    this.name = 'DashDensityError';
  }
}

// Every subpath starts at the same position in this repeating pattern.
export function initialDash(pattern: number[], offset: number) {
  const period = pattern.reduce((sum, length) => sum + length, 0);

  if (!period || !Number.isFinite(period)) return;

  let phase = (Number.isFinite(offset) ? offset : 0) % period;

  if (phase < 0) phase += period;

  let slot = 0;

  while (phase >= pattern[slot]) {
    phase -= pattern[slot];
    slot = (slot + 1) % pattern.length;
  }

  return { left: pattern[slot] - phase, period, slot };
}

/** Emit intervals in curve parameter space. The same parameter locates the same point
 * before and after an affine transform. Zero gaps join adjoining painted intervals. */
export function walkIntervals(
  curves: paper.Curve[],
  pattern: number[],
  offset: number,
  visit: (index: number, from: number, to: number, paint: boolean) => void,
): void {
  const initial = initialDash(pattern, offset);

  if (!initial) return;

  const { period } = initial;
  let { left, slot } = initial;
  // Check before allocating the output. A tiny imported period on a bed-sized curve
  // can otherwise request billions of subpaths regardless of the input node count.
  const estimatedPeriods = curves.reduce((sum, curve) => sum + curve.length, 0) / period;

  if (estimatedPeriods * pattern.length > 2_000_000) throw new DashDensityError();

  for (const [index, curve] of curves.entries()) {
    const length = curve.length;
    let along = 0;
    let from = 0;

    while (along < length) {
      const step = Math.min(length - along, left);
      const next = step === length - along ? length : along + step;

      if (step > 0) {
        // An unrepresentably small period cannot advance a floating-point arc length.
        if (next === along) throw new DashDensityError();

        const to = next === length ? 1 : curve.getTimeAt(next);

        visit(index, from, to, slot % 2 === 0);
        from = to;
      }

      along = next;
      left -= step;

      if (left === 0) {
        slot = (slot + 1) % pattern.length;
        left = pattern[slot];
      }
    }
  }
}

export function readPaths(d: string): paper.CompoundPath {
  if (!paper.project) paper.setup(new paper.Size(1, 1));

  return new paper.CompoundPath({ insert: false, pathData: d });
}

/** Invert arc length in bed coordinates and emit the corresponding slice of the original cubic. */
export function segmentPath(d: string, array: number[], offset: number, matrix: paper.Matrix): string {
  const source = readPaths(d);
  const bed = matrix.isIdentity() ? source : (source.clone({ insert: false }) as paper.CompoundPath);

  if (source !== bed) bed.transform(matrix);

  const pattern = cuttingPattern(array);
  const output: string[] = [];

  for (const [subpath, path] of (source.children as paper.Path[]).entries()) {
    const runs: string[][] = [];
    let run: string[] | undefined;
    let startsPainted = false;
    const curves = path.curves;

    walkIntervals((bed.children[subpath] as paper.Path).curves, pattern, offset, (i, from, to, paint) => {
      if (!paint) {
        run = undefined;

        return;
      }

      const local = curves[i];
      const part = from === 0 && to === 1 ? local : local.getPart(from, to);

      if (!run) {
        run = ['M' + point(part.point1)];
        runs.push(run);

        if (i === 0 && from === 0) startsPainted = true;
      }

      run.push(
        local.hasHandles()
          ? 'C' +
              point(part.point1.add(part.handle1)) +
              ' ' +
              point(part.point2.add(part.handle2)) +
              ' ' +
              point(part.point2)
          : 'L' + point(part.point2),
      );
    });

    // A painted interval straddling the closure is a single cut through the seam.
    if (path.closed && startsPainted && run && runs.length > 1) {
      const first = runs.shift()!;
      const last = runs[runs.length - 1];

      for (let i = 1; i < first.length; i += 1) last.push(first[i]);
    }

    for (const commands of runs) output.push(commands.join(''));
  }

  return output.join('');
}

import { SVGPathData as SVG } from 'svg-pathdata';

type Command = InstanceType<typeof SVG>['commands'][number];
type AbsoluteCommand = Extract<
  Command,
  { type: typeof SVG.CLOSE_PATH | typeof SVG.CURVE_TO | typeof SVG.LINE_TO | typeof SVG.MOVE_TO }
>;

/**
 * Read only the divider's explicit M/L/C/Z commands and their normalized form.
 * Yield a failure marker on any other syntax so callers can discard partial output.
 * Replicate svgeditor/pathseg.js's decimal accumulation. Number(token) differs
 * exactly at some five-place rounding boundaries.
 */
export function* absoluteCommands(d: string): Generator<AbsoluteCommand | null> {
  let i = 0;
  const readNumber = () => {
    const negative = d[i] === '-';

    if (negative) i++;

    const first = i;
    let integer = 0;
    let digit = d.charCodeAt(i) - 48;

    while (digit >= 0 && digit <= 9) {
      integer = 10 * integer + digit;
      digit = d.charCodeAt(++i) - 48;
    }

    // With at most six integer digits a second conversion to five decimal
    // places cannot change the output of the first one.
    if (i === first || i - first > 6) return Number.NaN;

    let fraction = 1;
    let decimal = 0;

    if (d[i] === '.') {
      digit = d.charCodeAt(++i) - 48;

      if (!(digit >= 0 && digit <= 9)) return Number.NaN;

      while (digit >= 0 && digit <= 9) {
        fraction *= 0.1;
        decimal += digit * fraction;
        digit = d.charCodeAt(++i) - 48;
      }
    }

    return negative ? -(integer + decimal) : integer + decimal;
  };
  const readY = () => {
    if (d[i] !== ' ' && d[i] !== ',') return Number.NaN;

    i++;

    return readNumber();
  };

  let open = false;

  while (i < d.length) {
    const letter = d[i++];

    if (!open && letter !== 'M') return yield null;

    if (letter === 'z' || letter === 'Z') {
      yield { type: SVG.CLOSE_PATH };
      open = false;
    } else if (letter === 'M' || letter === 'L') {
      const x = readNumber();
      const y = readY();

      if (!Number.isFinite(x + y)) return yield null;

      open = true;
      yield { relative: false, type: letter === 'M' ? SVG.MOVE_TO : SVG.LINE_TO, x, y };
    } else if (letter === 'C') {
      const x1 = readNumber();
      const y1 = readY();

      if (d[i++] !== ' ') return yield null;

      const x2 = readNumber();
      const y2 = readY();

      if (d[i++] !== ' ') return yield null;

      const x = readNumber();
      const y = readY();

      if (!Number.isFinite(x1 + y1 + x2 + y2 + x + y)) return yield null;

      yield { relative: false, type: SVG.CURVE_TO, x, x1, x2, y, y1, y2 };
    } else {
      return yield null;
    }
  }
}

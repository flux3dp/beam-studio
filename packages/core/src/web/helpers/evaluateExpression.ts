interface Quantity {
  /** Explicit lengths are in millimetres. Bare numbers stay scalar until added to a length. */
  length: boolean;
  value: number;
}

const invalid: Quantity = { length: false, value: Number.NaN };
const unitScales = new Map([
  ['"', 25.4],
  ['cm', 10],
  ['in', 25.4],
  ['mm', 1],
]);

// UnitInput historically accepts a signed number, including a standalone exponent.
export const PLAIN_NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;

const evaluate = (input: string, displayScale?: number): number => {
  const source = input.trim().replaceAll(',', '.');
  let pos = 0;

  const peek = (): string | undefined => {
    while (source[pos] === ' ') pos += 1;

    return source[pos];
  };

  const millimetres = (term: Quantity) => term.value * (term.length ? 1 : (displayScale ?? 1));

  const parseNumber = (): Quantity => {
    const match = /^(\d+\.?\d*|\.\d+)/.exec(source.slice(pos));

    if (!match) return invalid;

    pos += match[0].length;

    const value = Number(match[0]);

    if (displayScale && peek()) {
      const suffix = /^[a-z]+|^"/i.exec(source.slice(pos))?.[0];

      if (suffix) {
        const scale = unitScales.get(suffix.toLowerCase());

        if (!scale) return invalid;

        pos += suffix.length;

        return { length: true, value: value * scale };
      }
    }

    return { length: false, value };
  };

  let parseExpression: (depth: number) => Quantity;

  const parseFactor = (depth: number): Quantity => {
    // Count unary minus and parentheses together, including alternating runs.
    if (depth >= 100) return invalid;

    const char = peek();

    if (char === '-') {
      pos += 1;

      const term = parseFactor(depth + 1);

      return { length: term.length, value: -term.value };
    }

    if (char === '(') {
      pos += 1;

      const term = parseExpression(depth + 1);

      if (peek() !== ')') return invalid;

      pos += 1;

      return term;
    }

    return parseNumber();
  };

  const parseTerm = (depth: number): Quantity => {
    let left = parseFactor(depth);

    for (let char = peek(); char === '*' || char === '/'; char = peek()) {
      pos += 1;

      const right = parseFactor(depth);

      if (right.length && (left.length || char === '/')) return invalid;

      if (!Number.isFinite(right.value) || (char === '/' && right.value === 0)) return invalid;

      left = {
        length: left.length || right.length,
        value: char === '*' ? left.value * right.value : left.value / right.value,
      };
    }

    return left;
  };

  parseExpression = (depth: number): Quantity => {
    let left = parseTerm(depth);

    for (let char = peek(); char === '+' || char === '-'; char = peek()) {
      pos += 1;

      const right = parseTerm(depth);
      const length = left.length || right.length;
      const a = length ? millimetres(left) : left.value;
      const b = length ? millimetres(right) : right.value;

      left = { length, value: char === '+' ? a + b : a - b };
    }

    return left;
  };

  if (!source) return Number.NaN;

  const result = millimetres(parseExpression(0));

  return peek() === undefined && Number.isFinite(result) ? result : Number.NaN;
};

/** Scalar arithmetic only. Malformed input, division by zero and non-finite results give NaN. */
export const evaluateExpression = (input: string): number => evaluate(input);

/** Evaluate a complete length expression in mm. A bare final value uses the displayed unit. */
export const evaluateLengthExpression = (input: string, isInch = false): number => {
  if (input.length > 2048) return Number.NaN;

  const source = input.trim().replaceAll(',', '.');
  const scale = isInch ? 25.4 : 1;
  const result = PLAIN_NUMBER.test(source) ? Number(source) * scale : evaluate(source, scale);

  return Math.abs(result) <= Number.MAX_SAFE_INTEGER ? result : Number.NaN;
};

/** Range to select on invalid Enter, falling back to the whole expression for syntax or arithmetic errors. */
export const invalidLengthRange = (input: string): [number, number] => {
  for (const match of input.matchAll(/[a-z°"'′″]+/gi)) {
    if (!unitScales.has(match[0].toLowerCase())) return [match.index, match.index + match[0].length];
  }

  return [0, input.length];
};

export default evaluateExpression;

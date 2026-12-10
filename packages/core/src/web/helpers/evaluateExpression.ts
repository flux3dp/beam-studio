/**
 * Evaluate a small arithmetic expression typed into a number field, such as `50+10` or `2*(3+4)`.
 *
 * Supports decimal numbers (`.` or `,` as the decimal separator), `+ - * /`, parentheses and unary
 * minus, with the usual precedence. Never uses eval and never throws: anything else (bad syntax,
 * division by zero, a non-finite result) gives NaN.
 */
export const evaluateExpression = (input: string): number => {
  const source = input.trim().replaceAll(',', '.');
  let pos = 0;

  const skipSpaces = (): void => {
    while (source[pos] === ' ') pos += 1;
  };

  const peek = (): string | undefined => {
    skipSpaces();

    return source[pos];
  };

  // Each parse step returns NaN on failure; NaN then propagates through the arithmetic.
  const parseNumber = (): number => {
    const match = /^(\d+\.?\d*|\.\d+)/.exec(source.slice(pos));

    if (!match) return Number.NaN;

    pos += match[0].length;

    return Number.parseFloat(match[0]);
  };

  let parseExpression: () => number;

  const parseFactor = (depth: number): number => {
    // guard against pathological nesting like "-----…" or "((((…"
    if (depth > 100) return Number.NaN;

    const char = peek();

    if (char === '-') {
      pos += 1;

      return -parseFactor(depth + 1);
    }

    if (char === '(') {
      pos += 1;

      const value = parseExpression();

      if (peek() !== ')') return Number.NaN;

      pos += 1;

      return value;
    }

    return parseNumber();
  };

  const parseTerm = (): number => {
    let value = parseFactor(0);

    for (let char = peek(); char === '*' || char === '/'; char = peek()) {
      pos += 1;

      const right = parseFactor(0);

      if (char === '*') value *= right;
      else if (right === 0) return Number.NaN;
      else value /= right;
    }

    return value;
  };

  let nesting = 0;

  parseExpression = (): number => {
    nesting += 1;

    if (nesting > 100) return Number.NaN;

    let value = parseTerm();

    for (let char = peek(); char === '+' || char === '-'; char = peek()) {
      pos += 1;

      const right = parseTerm();

      value = char === '+' ? value + right : value - right;
    }

    nesting -= 1;

    return value;
  };

  if (!source) return Number.NaN;

  const result = parseExpression();

  if (peek() !== undefined) return Number.NaN;

  return Number.isFinite(result) ? result : Number.NaN;
};

export default evaluateExpression;

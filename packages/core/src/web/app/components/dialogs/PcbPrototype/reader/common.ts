import type { Point } from '../types';

export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

export class Budget {
  private points = 750000;
  private operations = 50000;

  consume(points: number) {
    this.points -= points;
    this.operations -= 1;
    check(this.points >= 0 && this.operations >= 0, 'PCB preview complexity limit exceeded.');
  }
}

export class Coordinates {
  private unit = 0;
  private digits = 0;
  private decimals = 0;
  private pad?: string;
  private override = false;

  constructor(format?: string) {
    if (format?.trim()) {
      const parts = format.trim().match(/^(mm|inch)\s+([1-6]):([1-7])\s+(LZ|TZ)$/i);

      check(parts, 'Expected drill format like “mm 3:3 TZ” or “inch 2:4 LZ”.');
      this.units(parts[1].toLowerCase() === 'mm', parts[4].toUpperCase() === 'LZ' ? 'right' : 'left');
      this.format(+parts[2], +parts[3]);
      this.override = true;
    }
  }

  units(metric: boolean, pad?: string) {
    if (this.override) return;

    check(!this.unit, 'Multiple unit declarations.');
    this.unit = metric ? 1 : 25.4;

    if (pad) this.pad = pad;
  }

  format(integer: number, decimals: number, padding?: string) {
    if (this.override) return;

    check(!this.digits || (this.decimals === decimals && this.digits === integer + decimals), 'Conflicting formats.');

    if (padding) this.pad = padding;

    this.decimals = decimals;
    this.digits = integer + decimals;
  }

  info() {
    check(this.unit, 'Missing units.');

    const format = this.digits ? [this.digits - this.decimals, this.decimals].join(':') : 'decimal';

    return [this.unit === 1 ? 'mm' : 'inch', format, this.pad && 'pad ' + this.pad, this.override && 'override']
      .filter(Boolean)
      .join(' · ');
  }

  size(input: string) {
    const result = Number(input) * this.unit;

    check(result > 0 && result <= 1000, 'Check units and diameter.');

    return result;
  }

  value(input?: string, previous?: number) {
    if (input == null) {
      check(previous != null, 'First coordinate requires X and Y.');

      return previous;
    }

    check(this.unit, 'Missing units.');

    let n = Number(input);

    if (!input.includes('.')) {
      check(this.digits, 'Ambiguous coordinate. Specify the fixed format or export decimals.');

      const missing = this.digits - input.replace(/^[-+]/, '').length;

      check(missing >= 0 && (!missing || this.pad), 'Check format and zero suppression.');
      n *= 10 ** ((this.pad === 'right' ? missing : 0) - this.decimals);
    }

    check(Math.abs(n * this.unit) <= 100000, 'Coordinate out of range.');

    return Math.round(n * this.unit * 1e6) / 1e6;
  }

  point(x?: string, y?: string, previous?: Point): Point {
    return { x: this.value(x, previous?.x), y: this.value(y, previous?.y) };
  }
}

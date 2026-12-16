import { SVGPathData as SVG } from 'svg-pathdata';

export type BooleanMode = 'diff' | 'intersect' | 'union' | 'xor';
export interface Operand {
  d: string;
  evenOdd: boolean;
  matrix: [number, number, number, number, number, number];
}

export interface Request {
  mode: BooleanMode;
  operands: Operand[];
}

interface Reactor {
  _initialize(): void;
  booleanInput(size: number): number;
  booleanOutput(): number;
  booleanRun(operation: number): number;
  memory: WebAssembly.Memory;
}

export async function loadBooleanEngine(bytes: ArrayBuffer): Promise<Reactor> {
  // libc++ links unused file descriptors for diagnostics. The reactor has no host access.
  const deny = () => {
    throw new Error('Unexpected WASI request');
  };
  const { instance } = await WebAssembly.instantiate(bytes, {
    wasi_snapshot_preview1: { fd_close: deny, fd_seek: deny, fd_write: deny },
  });
  const api = instance.exports as unknown as Reactor;

  api._initialize();

  return api;
}

const opcodes = { diff: 2, intersect: 0, union: 1, xor: 3 } as const;

function append(operand: Operand, values: number[]) {
  values.push(operand.evenOdd ? 5 : 4);

  const path = new SVG(operand.d)
    .toAbs()
    .normalizeST()
    .normalizeHVZ(false)
    .qtToC()
    .aToC()
    .matrix(...operand.matrix);
  let open = false;

  for (const cmd of path.commands) {
    if (cmd.type === SVG.MOVE_TO) {
      if (open) values.push(3);

      values.push(0, cmd.x, cmd.y);
      open = true;
    } else if (cmd.type === SVG.LINE_TO) {
      values.push(1, cmd.x, cmd.y);
    } else if (cmd.type === SVG.CURVE_TO) {
      values.push(2, cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y);
    } else if (cmd.type === SVG.CLOSE_PATH) {
      values.push(3);
      open = false;
    } else {
      throw new Error('Unsupported path command');
    }
  }

  // As in the editor, a filled contour is closed even when the last Z is implicit.
  if (open) values.push(3);
}

export function runBoolean(api: Reactor, { mode, operands }: Request): string {
  const input: number[] = [];

  for (const operand of operands) append(operand, input);

  const ptr = api.booleanInput(input.length);

  if (!ptr) throw new Error('Oversized boolean input');

  new Float64Array(api.memory.buffer, ptr, input.length).set(input);

  const length = api.booleanRun(opcodes[mode]);

  if (length < 0) throw new Error('Invalid or oversized boolean geometry');

  const output = new Float64Array(api.memory.buffer, api.booleanOutput(), length);
  const chunks: string[] = [];
  let i = 0;
  const next = () => Math.round(output[i++] * 1e5) / 1e5;

  // Native contours explicitly repeat their first point before Z, as Beam's path editor expects.
  while (i < length) {
    const op = output[i++];

    if (op === 3) {
      chunks.push('Z');
    } else if (op === 2) {
      chunks.push('C' + next() + ' ' + next() + ' ' + next() + ' ' + next() + ' ' + next() + ' ' + next());
    } else {
      chunks.push((op === 0 ? 'M' : 'L') + next() + ' ' + next());
    }
  }

  return chunks.join('');
}

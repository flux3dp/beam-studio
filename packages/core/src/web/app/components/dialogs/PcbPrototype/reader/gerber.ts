import type { Point, Polygon, Primitive } from '../types';

import { type Aperture, aperture } from './aperture';
import { type Budget, check, Coordinates } from './common';
import { arc, close, stitch, stroke } from './shapes';

interface Repeat {
  dx: number;
  dy: number;
  nx: number;
  ny: number;
  start: number;
}

export function gerber(text: string, outline: boolean, budget: Budget) {
  const coords = new Coordinates();
  const tools = new Map<number, Aperture>();
  const macros = new Map<string, string[]>();
  const edges: Polygon[] = [];
  const primitives: Primitive[] = [];
  let tool: Aperture | undefined;
  let previous: Point | undefined;
  let repeat: Repeat | undefined;
  let region: Polygon[] | undefined;
  let contour: Polygon = [];
  let padding: string | undefined;
  let mode = 1;
  let operation = 0;
  let clear = false;
  let ended = false;
  let line = 1;

  function emit(polygons: Polygon[], polarity = clear) {
    budget.consume(polygons.reduce((n, p) => n + p.length, 0));
    primitives.push({ clear: polarity, polygons });
  }

  function endContour() {
    if (contour.length) region!.push(close(contour));

    contour = [];
  }

  function endRepeat(block: Repeat) {
    const original = primitives.slice(block.start);

    for (let j = 0; j < block.ny; j++) {
      for (let i = 0; i < block.nx; i++) {
        if (!i && !j) continue;

        for (const primitive of original) {
          const shifted = primitive.polygons.map((p) =>
            p.map(({ x, y }) => ({ x: x + i * block.dx, y: y + j * block.dy })),
          );

          emit(shifted, primitive.clear);
        }
      }
    }
  }

  function draw(path: Polygon) {
    if (region) {
      budget.consume(path.length);

      if (!contour.length) contour.push(path[0]);

      contour.push(...path.slice(1));

      return;
    }

    check(tool, 'Undefined aperture.');

    if (outline) {
      check(!clear, 'Clear outline segments are ambiguous.');
      budget.consume(path.length);
      edges.push(path);

      return;
    }

    check(tool.radius, 'Drawing requires a solid round aperture.');
    for (let k = 1; k < path.length; k++) emit([stroke(path[k - 1], path[k], tool.radius)]);
  }

  function process(command: string) {
    check(!ended, 'Data after M02.');

    if (
      /^G0?4/.test(command) ||
      /^(TF\.|TA\.|TO\.|TD|IPPOS$|G90$|G75$|LMN$|LR0(?:\.0+)?$|LS1(?:\.0+)?$)/.test(command)
    ) {
      return;
    }

    if (command === 'M02') {
      ended = true;

      return;
    }

    if (command === 'G36') {
      check(!region && !outline, 'Nested or outline regions unsupported.');
      region = [];

      return;
    }

    if (command === 'G37') {
      check(region, 'Unexpected region end.');
      endContour();
      check(region.length, 'Empty region.');
      emit(region);
      region = undefined;

      return;
    }

    if (command === 'LPD' || command === 'LPC') {
      check(!region, 'Polarity change inside region.');
      clear = command === 'LPC';

      return;
    }

    if (command === 'SR') {
      check(repeat && !region, 'Unexpected repeat end.');
      endRepeat(repeat);
      repeat = undefined;

      return;
    }

    const sr = command.match(/^SRX(\d+)Y(\d+)I(\d*\.?\d+)J(\d*\.?\d+)$/);

    if (sr) {
      check(
        !repeat && !region && !outline && +sr[1] > 0 && +sr[2] > 0 && +sr[1] * +sr[2] <= 256,
        'Unsupported repeat.',
      );
      repeat = {
        dx: coords.size('1') * +sr[3],
        dy: coords.size('1') * +sr[4],
        nx: +sr[1],
        ny: +sr[2],
        start: primitives.length,
      };
      check(repeat.dx < 1000 && repeat.dy < 1000, 'Repeat offset out of range.');

      return;
    }

    const fmt = command.match(/^FS([LT])AX([1-6])([1-7])Y\2\3$/);

    if (fmt) {
      check(!padding, 'Duplicate format.');
      padding = fmt[1] === 'T' ? 'right' : 'left';
      coords.format(+fmt[2], +fmt[3], padding);

      return;
    }

    if (command === 'MOMM' || command === 'MOIN') {
      coords.units(command === 'MOMM');

      return;
    }

    const def = command.match(/^ADD(\d+)([^,]+),(.+)$/);

    if (def) {
      const id = +def[1];

      check(id >= 10 && !tools.has(id), 'Invalid or duplicate aperture.');
      budget.consume(0);
      tools.set(id, aperture(def[2], def[3], coords, macros, budget));

      return;
    }

    const select = command.match(/^(?:G54)?D(\d+)$/);

    if (select && +select[1] >= 10) {
      tool = tools.get(+select[1]);
      check(tool, 'Undefined aperture D' + select[1]);

      return;
    }

    let body = command;
    const interpolation = command.match(/^G0?([123])(?=[XYIJD]|$)/);

    if (interpolation) {
      mode = +interpolation[1];
      body = command.slice(interpolation[0].length);

      if (!body) return;
    }

    const motion = body.match(/^(?:X([+-]?\d+))?(?:Y([+-]?\d+))?(?:I([+-]?\d+))?(?:J([+-]?\d+))?(?:D0?([123]))?$/);

    check(motion, 'Unsupported Gerber command ' + command.slice(0, 48));
    operation = Number(motion[5]) || operation;
    check(operation && padding, 'Missing operation or Gerber format.');

    const next = coords.point(motion[1], motion[2], previous);

    if (operation !== 1 || mode === 1) check(!motion[3] && !motion[4], 'Unexpected I/J offset.');

    if (operation === 2) {
      if (region) endContour();
    } else if (operation === 3) {
      check(tool && !outline && !region, 'Unexpected flash or undefined aperture.');
      for (const polygons of tool.flash(next)) emit(polygons);
    } else {
      check(previous, 'Missing drawing start point.');
      draw(
        mode === 1
          ? [previous, next]
          : arc(previous, next, coords.value(motion[3], 0), coords.value(motion[4], 0), mode === 2),
      );
    }

    previous = next;
  }

  try {
    let macro: string[] | undefined;
    let extended = false;

    for (const part of text.split('%')) {
      const tokens = part.split('*');

      const tail = tokens.pop()!;

      check(!tail.trim(), 'Unterminated Gerber command.');
      for (const token of tokens) {
        const raw = token.trim();
        const command = raw.replace(/\s/g, '').toUpperCase();

        line += (token.match(/\n/g) ?? []).length;

        if (!command) continue;

        check(command.length <= 16384, 'Gerber command too long.');

        if (macro) {
          check(macro.length < 64, 'Macro exceeds preview limit.');
          macro.push(command);
        } else if (extended && command.startsWith('AM')) {
          macro = [];
          check(!macros.has(command.slice(2)), 'Duplicate macro.');
          macros.set(command.slice(2), macro);
        } else {
          process(command);
        }
      }
      line += (tail.match(/\n/g) ?? []).length;
      macro = undefined;
      extended = !extended;
    }

    check(extended && ended && !region && !repeat, 'Incomplete Gerber file.');

    if (outline) emit(stitch(edges), false);

    check(outline ? edges.length : primitives.length, 'No artwork.');

    return { info: 'Gerber · ' + coords.info() + ' · ' + primitives.length + ' objects', primitives };
  } catch (e) {
    throw new Error('Line ' + line + ' · ' + (e as Error).message);
  }
}

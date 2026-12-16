import type { Hole, Intent, Point, Source } from '../types';

import { type Budget, check, Coordinates } from './common';

function plating(value: string): Intent {
  if (/(?:^|[,._=-])(?:NPTH|NON[-_ ]?PLATED)(?:$|[,._*-])/i.test(value)) return 'NPTH';

  if (/(?:^|[,._=-])(?:PTH|PLATED)(?:$|[,._*-])/i.test(value)) return 'PTH';

  return 'unknown';
}

export function drill({ name, text }: Source, budget: Budget, override?: string, fileFunction?: string) {
  const coords = new Coordinates(override);
  const tools = new Map<number, { diameter: number; intent: Intent }>();
  const hits: Hole[] = [];
  const named = plating(name.split('/').pop()!);
  const declared = plating(fileFunction ?? '');
  let intent: Intent = 'unknown';
  let tool = 0;
  let previous: Point | undefined;
  let ended = false;
  let routing = false;
  let down = false;
  let line = 0;

  check(named === 'unknown' || declared === 'unknown' || named === declared, 'Conflicting plating declarations.');

  function point(value: string) {
    const m = value.match(/^(?:X([+-]?(?:\d+\.?\d*|\.\d+)))?(?:Y([+-]?(?:\d+\.?\d*|\.\d+)))?$/);

    check(m && value, 'Unsupported drill instruction ' + value.slice(0, 40));
    previous = coords.point(m[1], m[2], previous);

    return previous;
  }

  function hit(start: Point, end?: Point) {
    const bit = tools.get(tool);

    check(bit, 'Undefined drill tool T' + tool);
    budget.consume(1);
    hits.push({ ...start, ...bit, ...(end && { end }), tool: 'T' + String(tool).padStart(2, '0') });
  }

  try {
    for (const raw of text.split(/\r\n?|\n/)) {
      line++;

      const command = raw.trim().toUpperCase();

      check(command.length <= 4096, 'Drill command too long.');

      if (command.startsWith(';')) {
        const fmt = command.match(/FORMAT\s*=\s*([1-6])[:.]([1-7])/);

        if (fmt) coords.format(+fmt[1], +fmt[2]);

        if (/TYPE=|TA\.APERFUNCTION/.test(command)) intent = plating(command);

        if (/BLIND|BURIED|MICROVIA/.test(command)) throw new Error('Only through holes are supported.');

        continue;
      }

      const s = command.split(';', 1)[0].replace(/\s/g, '');

      if (!s) continue;

      check(!ended, 'Data after drill program end.');

      if (/^(M48|%|M95|G90|FMAT,2|VER,1)$/.test(s)) continue;

      if (s === 'M30' || s === 'M00') {
        ended = true;
        continue;
      }

      const unit = s.match(/^(METRIC|INCH|M71|M72)(?:,(LZ|TZ))?(?:,(0+)\.(0+))?$/);

      if (unit) {
        // Excellon names the zeros retained. Gerber FS names those suppressed.
        coords.units(/METRIC|M71/.test(unit[1]), unit[2] && (unit[2] === 'LZ' ? 'right' : 'left'));

        if (unit[3]) coords.format(unit[3].length, unit[4].length);

        continue;
      }

      const bit = s.match(/^T(\d+)(?:(?:F[\d.]+)?(?:S[\d.]+)?C(\d*\.?\d+)(?:F[\d.]+)?(?:S[\d.]+)?)?$/);

      if (bit) {
        check(!down, 'Tool change during routing.');

        const id = +bit[1];

        if (!bit[2]) {
          tool = id;
        } else {
          check(!tools.has(id) && id > 0, 'Duplicate or invalid drill tool.');

          const fallback = declared === 'unknown' ? named : declared;

          check(intent === 'unknown' || fallback === 'unknown' || intent === fallback, 'Conflicting tool plating.');
          budget.consume(0);
          tools.set(id, { diameter: coords.size(bit[2]), intent: intent === 'unknown' ? fallback : intent });
          intent = 'unknown';
        }

        continue;
      }

      if (s === 'G05' || s === 'M16' || s === 'M15') {
        if (s === 'M15') check(routing && previous && !down, 'Missing route start.');
        else check(s !== 'G05' || !down, 'Incomplete route.');

        down = s === 'M15';

        if (s === 'G05') routing = false;

        continue;
      }

      if (s.startsWith('G00')) {
        check(!down, 'Rapid motion while routing.');
        point(s.slice(3));
        routing = true;
        continue;
      }

      if (routing) {
        const start = previous;

        check(start && down && s.startsWith('G01'), 'Expected linear slot G01.');
        hit(start, point(s.slice(3)));
      } else {
        const parts = s.split('G85');

        check(parts.length <= 2, 'Invalid G85 slot.');

        const start = parts[0] ? point(parts[0]) : previous;

        check(start, 'Missing slot start.');
        hit(start, parts.length === 2 ? point(parts[1]) : undefined);
      }
    }
    check(ended && !down, 'Incomplete drill program.');

    return { holes: hits, info: 'Excellon · ' + coords.info() + ' · ' + hits.length + ' hits' };
  } catch (e) {
    throw new Error('Line ' + line + ' · ' + (e as Error).message);
  }
}

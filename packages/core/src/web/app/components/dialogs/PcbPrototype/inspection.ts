import { solveRegistration } from './alignment/registration';
import { outputBounds } from './compile';
import type { Issue, Project, Result } from './project';
import type { Point, Polygon, Side } from './types';

// The inspection frame is read-only. Use the exact same single physical flip
// and fit as the exporter, including the translation in a measured lens field.
export function inspection(p: Project, r: Result, side: Side, review: boolean) {
  const face = r.faces[side];
  const fit = solveRegistration(p.alignment, face.bounds);
  const output = review && (!r.sides.includes('bottom') || fit.valid);
  const map = (pt: Point) => (output && side === 'bottom' ? fit.map(pt) : pt);
  const paths = (list: Polygon[]) => list.map((poly) => poly.map(map));
  const rows = r.drills.rows.filter((row) => !output || row.route !== 'exclude');
  const holes = rows.map(({ diameter, hole }) => ({
    ...hole,
    ...map(hole),
    diameter: diameter > 0 ? diameter : hole.diameter,
    end: hole.end && map(hole.end),
  }));
  const geometry = output
    ? {
        ...face,
        board: paths(face.board),
        bounds: outputBounds(p, r),
        copper: paths(face.copper),
        keep: paths(face.keep),
        removal: paths(face.removal),
        target: paths(face.target ?? face.copper),
      }
    : face;

  return { geometry, holes, output, rows, zones: paths(p[side].zones) };
}

export function groupChecks(r: Result): Issue[] {
  const checkList: Issue[] = [];
  const pending = new Map<string, Issue>();

  for (const issue of r.issues) {
    const row = issue.hole !== undefined ? r.drills.rows[issue.hole] : undefined;

    if (
      !row ||
      !issue.instruction ||
      ![
        'Assign PTH or NPTH intent.',
        'Choose a connection method for this PTH.',
        'Explain how you verified the plating assignment.',
        'Explain the change in plating intent.',
        'Explain the exclusion.',
      ].includes(issue.instruction)
    ) {
      checkList.push(issue);
      continue;
    }

    const { original: h, source } = row;
    const key = JSON.stringify([
      source,
      h.tool,
      h.diameter,
      h.intent,
      Boolean(h.end),
      issue.instruction,
      row.route === 'existing',
    ]);
    let first = pending.get(key);

    if (!first) {
      first = {
        group: true,
        hole: row.index,
        holeIndices: [],
        instruction: issue.instruction,
        message: '',
        points: [],
        step: 'holes',
      };
      checkList.push(first);
      pending.set(key, first);
    }

    first.holeIndices!.push(row.index);
    first.points!.push(row.hole);
    first.message =
      source + ' · ' + h.tool + ' · Ø' + h.diameter + ' × ' + first.points!.length + ' · ' + issue.instruction;
  }

  return checkList;
}

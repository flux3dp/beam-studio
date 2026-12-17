import { solveRegistration } from './alignment/registration';
import { inspectDrills, prepareRows } from './drillEngine';
import { computeGeometry } from './geometry';
import type { Project, Result } from './project';
import { parseBoard } from './reader';
import { stroke } from './reader/shapes';
import { inspectStock } from './stock/model';
import type { Bounds, Point, Side } from './types';

// Measured fixture coordinates share the CAD origin. Enlarge BOTH output frames
// to the selected field to preserve a measured translation without SVG clipping.
export function outputBounds(p: Project, r: Pick<Result, 'faces' | 'sides'>): Bounds {
  const b = r.faces.top.bounds;

  if (!r.sides.includes('bottom') || p.alignment.nominal) return b;

  return { height: p.lens, width: p.lens, x: b.x + (b.width - p.lens) / 2, y: b.y + (b.height - p.lens) / 2 };
}

export function outputFace(p: Project, r: Result, side: Side) {
  if (p.snapshot !== r.snapshot || r.issues.length || !r.sides.includes(side)) {
    throw new Error('Check this board before export.');
  }

  const area = r.faces[side].removal;
  const bounds = outputBounds(p, r);

  if (side === 'top') return { bounds, polygons: area };

  const fit = solveRegistration(p.alignment, r.faces.bottom.bounds);

  if (!fit.valid) throw new Error(fit.error);

  return { bounds, polygons: area.map((path) => path.map(fit.map)) };
}

export function compile(project: Project): Result {
  const board = parseBoard(project.sources, project.roles, project.formats);
  const sides: Side[] = (['top', 'bottom'] as const).filter((side) =>
    board.layers.some((layer) => layer.role === side),
  );
  const rows = prepareRows(board, project.drilling);
  const holes = rows.map((row) => row.hole);
  const openings = (side: Side) => {
    if (project[side].mode !== 'isolation') return [];

    // The rigid-fit residual is invariant to the center of reflection.
    const fit = solveRegistration(project.alignment, { height: 1, width: 1, x: 0, y: 0 });
    const margin = project.drilling.clearance + (side === 'bottom' && fit.valid ? fit.residual : 0);

    // stroke approximates arcs from the inside to 1 µm. Add 2 µm for chord and integer-grid rounding.
    return rows
      .filter((row) => row.route !== 'exclude' && row.hole.intent === 'NPTH')
      .map(({ assignment, hole }) =>
        stroke(
          hole,
          hole.end ?? hole,
          (hole.diameter + (assignment.route === 'uv' ? Math.max(0, assignment.correction) : 0)) / 2 + margin + 0.002,
        ),
      );
  };
  const faces = {
    bottom: computeGeometry(board.layers, 'bottom', project.bottom, openings('bottom')),
    top: computeGeometry(board.layers, 'top', project.top, openings('top')),
  };
  const issues: Result['issues'] = board.issues.map((message) => ({
    layer: board.layers.find((l) => message.startsWith(l.name + ' · '))?.name,
    message,
    step: 'files',
  }));
  const stock = project.stock && inspectStock(project.stock, holes, faces);

  if (stock) {
    for (const message of stock.issues) issues.push({ message, step: 'files' });

    // Re-run connectivity after protection to catch newly bridged islands.
    if (!stock.issues.length && stock.protect.length) {
      for (const side of sides) {
        const face = project[side];

        faces[side] = computeGeometry(
          board.layers,
          side,
          { ...face, zones: [...face.zones, ...stock.protect] },
          openings(side),
        );
      }
    }
  }

  const { bounds } = faces.top;

  if (Math.max(bounds.width, bounds.height) > project.lens) {
    issues.push({ message: 'Board exceeds the selected lens field.', step: 'files' });
  }

  for (const side of sides) {
    const face = faces[side];

    for (const message of face.issues) issues.push({ message, points: face.bridges, side, step: 'copper' });

    if (!face.removal.length) issues.push({ message: 'No copper removal area.', side, step: 'copper' });
  }

  if (!sides.length) issues.push({ message: 'A copper layer is required.', step: 'files' });

  if (sides.includes('bottom')) {
    const fit = solveRegistration(project.alignment, bounds);
    const frame = outputBounds(project, { faces, sides });
    const outside = ({ x, y }: Point) =>
      x < frame.x - 1e-6 || x > frame.x + frame.width + 1e-6 || y < frame.y - 1e-6 || y > frame.y + frame.height + 1e-6;

    if (!fit.valid) {
      issues.push({ message: fit.error, step: 'alignment' });
    } else if (faces.bottom.board.some((path) => path.some((point) => outside(fit.map(point))))) {
      issues.push({ message: 'Registered board exceeds the lens field.', step: 'alignment' });
    }
  }

  const drills = inspectDrills(rows, stock?.existing ?? [], project, board, faces, sides);

  for (const issue of drills.issues) issues.push(issue);

  if (project.recheckNotes) issues.push({ message: 'Confirm the handoff notes after these changes.', step: 'review' });

  return { board, drills, faces, holes, issues, sides, snapshot: project.snapshot, stock };
}

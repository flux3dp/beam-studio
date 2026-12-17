import { solveRegistration } from './alignment/registration';
import type { Assignment, Drilling, DrillReport, HoleRow } from './drilling';
import { defaultAssignment } from './drilling';
import { containsPoint, ringOnLayer, ringWidth } from './geometry';
import type { Issue, Project } from './project';
import { circle } from './reader/shapes';
import type { Board, Geometry, Hole, Point, Polygon, Side } from './types';

const epsilon = 1e-9;
const within = (value: number, from: number, to: number) => Number.isFinite(value) && value >= from && value <= to;

function validAssignment(edit: Assignment): boolean {
  return (
    !!edit &&
    ['NPTH', 'PTH', 'unknown'].includes(edit.intent) &&
    ['exclude', 'external', 'uv'].includes(edit.route) &&
    ['plating', 'rivet', 'unassigned', 'wire'].includes(edit.connection) &&
    within(edit.correction, -1, 1) &&
    typeof edit.reason === 'string' &&
    edit.reason.length <= 200
  );
}

export function validateDrilling(value: unknown): value is Drilling {
  if (!value || typeof value !== 'object') return false;

  const d = value as Drilling;

  return (
    !!d.offset &&
    within(d.offset.x, -1000, 1000) &&
    within(d.offset.y, -1000, 1000) &&
    within(d.ring, 0.001, 10) &&
    within(d.clearance, 0.001, 10) &&
    typeof d.noHoles === 'boolean' &&
    !!d.edits &&
    typeof d.edits === 'object' &&
    !Array.isArray(d.edits) &&
    Object.entries(d.edits).every(
      ([key, edit]) => /^(0|[1-9]\d{0,4})$/.test(key) && Number(key) < 50000 && validAssignment(edit),
    )
  );
}

export function prepareRows(board: Board, d: Drilling): HoleRow[] {
  const rows: HoleRow[] = [];
  const shift = ({ x, y }: Point) => ({ x: x + d.offset.x, y: y + d.offset.y });

  for (const layer of board.layers) {
    for (const original of layer.holes) {
      const index = rows.length;
      const assignment = d.edits[index] ?? defaultAssignment(original);
      const hole = { ...original, ...shift(original), intent: assignment.intent };

      if (original.end) hole.end = shift(original.end);

      rows.push({
        assignment,
        connection: assignment.connection,
        diameter: original.diameter,
        edge: 0,
        hole,
        index,
        original,
        rings: {},
        route: assignment.route,
        source: layer.name,
      });
    }
  }

  return rows;
}

function pointDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length2 = dx * dx + dy * dy;
  const t = length2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2)) : 0;

  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function segmentDistance(a: Point, b: Point, c: Point, d: Point): number {
  if (turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0) return 0;

  return Math.min(pointDistance(a, c, d), pointDistance(b, c, d), pointDistance(c, a, b), pointDistance(d, a, b));
}

// Signed edge clearance for round holes and the full swept width of a straight
// slot. A slot can cross a cutout even when both ends are well inside the board.
function margin(contours: Polygon[], hole: Hole, inside: boolean): number {
  const { diameter, end } = hole;

  if (!end) {
    const distance = ringWidth(contours, { ...hole, diameter: 0 });

    return (inside ? distance : -distance) - diameter / 2;
  }

  let distance = Infinity;

  for (const path of contours) {
    let previous = path[path.length - 1];

    for (const point of path) {
      distance = Math.min(distance, segmentDistance(hole, end, previous, point));
      previous = point;
    }
  }

  return (containsPoint(contours, hole) === inside ? distance : -distance) - diameter / 2;
}

type Report = (row: HoleRow, message: string, side?: Side) => void;

const radius = (row: HoleRow) => Math.max(row.hole.diameter, row.diameter) / 2;
const mm = (v: number) => (Number.isFinite(v) ? v.toFixed(4) + ' mm' : 'unavailable');

function checkSpacing(rows: HoleRow[], clearance: number, issue: Report) {
  const boxes = rows
    .filter(({ route }) => route !== 'exclude')
    .map((row) => {
      const { hole } = row;
      const end = hole.end ?? hole;
      const r = radius(row);

      return {
        bottom: Math.min(hole.y, end.y) - r,
        left: Math.min(hole.x, end.x) - r,
        right: Math.max(hole.x, end.x) + r,
        row,
        top: Math.max(hole.y, end.y) + r,
      };
    })
    .sort((a, b) => a.left - b.left);
  const flagged = new Set<number>();

  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    const h = a.row.hole;

    for (let j = i + 1; j < boxes.length && boxes[j].left < a.right + clearance; j++) {
      const b = boxes[j];

      if (b.bottom >= a.top + clearance || a.bottom >= b.top + clearance) continue;

      const k = b.row.hole;
      const gap = segmentDistance(h, h.end ?? h, k, k.end ?? k) - radius(a.row) - radius(b.row);

      if (gap + epsilon >= clearance) continue;

      const flag = (row: HoleRow, other: HoleRow) => {
        if (flagged.has(row.index)) return;

        flagged.add(row.index);

        const label = gap <= 0 ? 'Duplicate or overlapping hole' : 'Insufficient clearance to hole';

        issue(row, label + ' #' + (other.index + 1) + '. Gap ' + mm(gap) + ', required ' + mm(clearance) + '.');
      };

      flag(a.row, b.row);
      flag(b.row, a.row);
    }
  }
}

export function inspectDrills(
  rows: HoleRow[],
  existing: number[],
  p: Project,
  board: Board,
  faces: Record<Side, Geometry>,
  sides: Side[],
): DrillReport {
  const d = p.drilling;
  const issues: Issue[] = [];
  const matches = new Set(existing);
  const fit = solveRegistration(p.alignment, faces.bottom.bounds);
  const issue: Report = (row, message, side) => {
    issues.push({
      hole: row.index,
      instruction: message,
      message: '#' + (row.index + 1) + ' · ' + row.hole.tool + ' · ' + message,
      points: [row.hole],
      side,
      step: 'holes',
    });
  };

  if (!rows.length && !d.noHoles) {
    issues.push({ message: 'Confirm this board has no holes or import a drill file.', step: 'holes' });
  }

  if (rows.length && d.noHoles) {
    issues.push({ message: 'Drill files contain holes. Clear the no-holes confirmation.', step: 'holes' });
  }

  if (Object.keys(d.edits).some((key) => Number(key) >= rows.length)) {
    issues.push({ message: 'Some assignments have no source hole. Reset the drill assignments.', step: 'holes' });
  }

  for (const row of rows) {
    const { assignment, hole, index, original } = row;

    row.route = matches.has(index) ? 'existing' : assignment.route;
    row.connection =
      row.route === 'exclude' || hole.intent !== 'PTH'
        ? 'none'
        : row.route === 'existing'
          ? 'existing'
          : assignment.connection;
    row.diameter = hole.diameter + (row.route === 'uv' ? assignment.correction : 0);
    row.rings = {};

    if (hole.intent === 'unknown') issue(row, 'Assign PTH or NPTH intent.');

    if (hole.intent !== original.intent && !assignment.reason.trim()) {
      issue(
        row,
        original.intent === 'unknown'
          ? 'Explain how you verified the plating assignment.'
          : 'Explain the change in plating intent.',
      );
    }

    if (row.route === 'exclude') {
      if (!assignment.reason.trim()) issue(row, 'Explain the exclusion.');

      continue;
    }

    if (row.connection === 'unassigned') issue(row, 'Choose a connection method for this PTH.');

    if (row.route === 'uv') {
      if (p.machine !== 'UV') issue(row, 'Use external drilling with MOPA.');

      if (hole.end) issue(row, 'Route slots to external drilling.');

      if (!Number.isFinite(row.diameter) || row.diameter <= 0) issue(row, 'The corrected diameter must be positive.');
    }

    const probe = { ...hole, diameter: 2 * radius(row) };

    if (p.stock && row.route !== 'existing') {
      const { x, y } = faces.top.bounds;
      const touches = p.stock.vias.some(
        (v) => pointDistance({ x: v.x + x, y: v.y + y }, hole, hole.end ?? hole) <= v.pad / 2 + radius(row) + 0.001,
      );

      if (touches || hole.intent === 'PTH') issue(row, 'Resolve the mismatch with pre-plated stock.');
    }

    row.edge = margin(faces.top.board, probe, true);

    if (row.edge + epsilon < d.clearance) {
      issue(row, 'Board edge clearance ' + mm(row.edge) + ', required ' + mm(d.clearance) + '.');
    }

    for (const side of sides) {
      const face = faces[side];
      const layer = board.layers.find((l) => l.role === side);
      const residual = side === 'bottom' ? fit.residual : 0;

      if (hole.intent === 'unknown') continue;

      const plated = hole.intent === 'PTH';
      let width: number;

      if (plated) {
        // Measure the source pad. Neither compensation nor a protected area
        // can repair an off-pad drill in the source data.
        width = !hole.end && layer ? ringOnLayer(layer, face.copper, probe) : margin(face.copper, probe, true);
      } else {
        // A protected existing mechanical bore has no physical foil inside it.
        width = margin(face.copper, probe, false);

        if (row.route !== 'existing') width = Math.min(width, margin(face.keep, probe, false));

        if (face.target) width = Math.min(width, margin(face.target, probe, false));

        for (const zone of p[side].zones) width = Math.min(width, margin([zone], probe, false));
      }

      row.rings[side] = width;

      const required = (plated ? d.ring : d.clearance) + residual;

      if (width + epsilon < required) {
        const rule = plated ? 'PTH ring' : 'NPTH copper clearance';

        issue(
          row,
          side +
            ' ' +
            rule +
            ' ' +
            mm(width) +
            ', required ' +
            mm(required) +
            ' at Ø' +
            probe.diameter.toFixed(3) +
            ' mm' +
            (row.route === 'uv' && row.diameter < probe.diameter ? ' (nominal fallback)' : '') +
            '.',
          side,
        );
      }
    }
  }

  checkSpacing(rows, d.clearance, issue);

  const uv = issues.length
    ? []
    : rows.filter(({ route }) => route === 'uv').map((row) => circle(row.hole, row.diameter / 2));

  return { issues, rows, uv };
}

import JSZip from 'jszip';

import { sha256 } from '@core/helpers/sha';

import { centerShift, mirror, solveRegistration } from './alignment/registration';
import { outputBounds, outputFace } from './compile';
import type { HoleRow } from './drilling';
import { renderSvg } from './geometry/export';
import { type Project, type Result, saveProject } from './project';
import { check } from './reader/common';

const review = 'Engineering review only. No production authorization.';
const fallback =
  'Use one route per hole ID. UV is a proposal only. Its nominal external fallback replaces it. Never drill both.';
const basis = 'CAD top view, Y up, original origin';

export function removalSvg(p: Project, r: Result, side: Result['sides'][number]) {
  const output = outputFace(p, r, side);

  return renderSvg(output.polygons, output.bounds, side + ' copper removal · ' + p.snapshot + ' · ' + review);
}

function validate(p: Project, r: Result) {
  check(p.snapshot && p.snapshot === r.snapshot, 'Recompile this project revision before export.');
  check(
    !p.recheckNotes && !r.issues.length && !r.board.issues.length && !r.drills.issues.length && !r.stock?.issues.length,
    'Resolve PCB issues before export.',
  );
  check(
    r.sides.length &&
      r.sides.every(
        (side) => (side === 'top' || side === 'bottom') && r.faces[side].removal.length && !r.faces[side].issues.length,
      ),
    'Check the copper faces before export.',
  );

  const { rows, uv } = r.drills;
  const existing = new Set(r.stock?.existing);
  const seen = new Set<number>();
  const active = new Set<string>();

  check(rows.length === r.holes.length && (rows.length === 0) === p.drilling.noHoles, 'Incomplete hole review.');
  for (const row of rows) {
    check(
      Number.isSafeInteger(row.index) && row.index >= 0 && row.index < rows.length && !seen.has(row.index),
      'Invalid drill ID.',
    );
    seen.add(row.index);
    check(['exclude', 'existing', 'external', 'uv'].includes(row.route), 'Invalid hole route.');
    check(existing.has(row.index) === (row.route === 'existing'), 'Stock assignment changed. Review all holes.');

    if (row.route === 'exclude') {
      check(row.assignment.reason.trim(), 'Missing hole exclusion reason.');
      continue;
    }

    const center = [row.hole.x, row.hole.y].join(',');

    check(!active.has(center), 'Duplicate drilling assignment.');
    active.add(center);
    check(
      row.assignment.intent !== 'unknown' && row.connection !== 'unassigned',
      'Unresolved hole intent or connection.',
    );

    if (row.route === 'uv') check(p.machine === 'UV' && !row.hole.end, 'Invalid UV proposal.');
  }
  check(uv.length === rows.filter((row) => row.route === 'uv').length, 'UV proposal count differs from the hole list.');
}

const finite = (value?: number) => (value != null && Number.isFinite(value) ? value : null);

function status(row: HoleRow, externalOnly: boolean) {
  if (row.route === 'existing') return 'existing_do_not_drill';

  if (row.route === 'exclude') return 'excluded_do_not_drill';

  if (row.route === 'uv') return externalOnly ? 'external_fallback_instead_of_uv' : 'uv_proposal_only';

  return 'external_nominal';
}

// The two schedules share IDs and CAD coordinates. Keep compensated values out
// of the external schedule, including ring measurements taken on a UV proposal.
const fields = {
  connection: (row: HoleRow) => row.connection,
  diameter_mm: (row: HoleRow, external: boolean) =>
    external || row.route !== 'uv' ? row.original.diameter : row.diameter,
  edge_clearance_mm: (row: HoleRow, external: boolean) =>
    row.route === 'exclude' || (external && row.route === 'uv') ? null : finite(row.edge),
  end_x_mm: (row: HoleRow) => row.hole.end?.x ?? null,
  end_y_mm: (row: HoleRow) => row.hole.end?.y ?? null,
  existing_stock: (row: HoleRow) => (row.route === 'existing' ? 'yes' : 'no'),
  hole_id: (row: HoleRow) => 'H' + String(row.index + 1).padStart(6, '0'),
  intent: (row: HoleRow) => row.assignment.intent,
  margin_type: (row: HoleRow) => (row.assignment.intent === 'PTH' ? 'annular_ring' : 'copper_clearance'),
  nominal_diameter_mm: (row: HoleRow) => row.original.diameter,
  reason: (row: HoleRow) => row.assignment.reason,
  ring_bottom_mm: (row: HoleRow, external: boolean) =>
    external && row.route === 'uv' ? null : finite(row.rings.bottom),
  ring_top_mm: (row: HoleRow, external: boolean) => (external && row.route === 'uv' ? null : finite(row.rings.top)),
  route: (row: HoleRow, external: boolean) => (external ? 'external' : row.route),
  shape: (row: HoleRow) => (row.hole.end ? 'slot' : 'round'),
  source: (row: HoleRow) => row.source,
  source_end_x_mm: (row: HoleRow) => row.original.end?.x ?? null,
  source_end_y_mm: (row: HoleRow) => row.original.end?.y ?? null,
  source_intent: (row: HoleRow) => row.original.intent,
  source_x_mm: (row: HoleRow) => row.original.x,
  source_y_mm: (row: HoleRow) => row.original.y,
  status,
  tool: (row: HoleRow) => row.original.tool,
  uv_correction_mm: (row: HoleRow, external: boolean) =>
    external || row.route !== 'uv' ? null : row.assignment.correction,
  x_mm: (row: HoleRow) => row.hole.x,
  y_mm: (row: HoleRow) => row.hole.y,
};

type Cell = null | number | string;

function encode(value: Cell) {
  if (value === null) return '';

  if (typeof value === 'number') {
    check(Number.isFinite(value), 'Non-finite hole coordinate.');

    return String(value);
  }

  // Keep untrusted file names and reasons inert in spreadsheet applications.
  const clean = value.replace(/[\r\n\t]/g, ' ');
  const guard = /^[\s\p{Cf}\p{Cc}]*[=+\-@＝＋－＠]/u.test(clean) ? "'" : '';

  return '"' + guard + clean.replaceAll('"', '""') + '"';
}

function schedule(p: Project, r: Result, external: boolean) {
  const meta = {
    basis,
    machine: p.machine,
    offset_x_mm: p.drilling.offset.x,
    offset_y_mm: p.drilling.offset.y,
    project_id: p.id,
    revision: p.revision,
    snapshot: p.snapshot,
    stock_id: p.stock?.id ?? null,
    stock_revision: p.stock?.revision ?? null,
    units: 'mm',
    use: 'engineering_only',
  };
  const header = [...Object.keys(meta), ...Object.keys(fields)];
  const rows = r.drills.rows.filter((row) => !external || row.route === 'external' || row.route === 'uv');
  const records = rows.map((row) => {
    const record: Record<string, Cell> = { ...meta };

    for (const [key, get] of Object.entries(fields)) {
      const value = get(row, external);

      record[key] = typeof value === 'number' ? Number(value.toFixed(9)) : value;
    }

    return record;
  });
  const lines = records.map((row) => header.map((key) => encode(row[key])).join(','));

  return { csv: [header.join(','), ...lines, ''].join('\r\n'), records };
}

export function holeCsv(p: Project, r: Result, externalOnly = false): string {
  validate(p, r);

  return schedule(p, r, externalOnly).csv;
}

function registration(p: Project, r: Result) {
  if (!r.sides.includes('bottom')) return null;

  const bounds = r.faces.bottom.bounds;
  const fit = solveRegistration(p.alignment, bounds);

  check(fit.valid, fit.error);

  const { axis, nominal } = p.alignment;

  return {
    ...p.alignment,
    angle_degrees: fit.angle,
    center_shift_mm: nominal ? null : centerShift(fit, bounds),
    centerline_mm: axis === 'x' ? bounds.x + bounds.width / 2 : bounds.y + bounds.height / 2,
    distances_mm: nominal ? null : fit.distances,
    expected_after_flip: fit.markers.map((point) => mirror(point, axis, bounds)),
    flip:
      axis === 'x' ? 'left to right about the vertical centerline' : 'top to bottom about the horizontal centerline',
    maximum_residual_mm: nominal ? null : fit.residual,
    registered: fit.markers.map(fit.map),
  };
}

export async function buildHandoff(p: Project, r: Result): Promise<Blob> {
  validate(p, r);

  const zip = new JSZip();
  const checksums: string[] = [];
  const add = (name: string, text: string) => {
    zip.file(name, text);
    checksums.push(sha256(text) + '  ' + name);
  };
  const frame = outputBounds(p, r);
  const fit = registration(p, r);
  const all = schedule(p, r, false);
  const external = schedule(p, r, true);
  const count = (route: HoleRow['route']) => r.drills.rows.filter((row) => row.route === route).length;
  const order = [
    'Confirm the stock, material lot, lens, board origin and orientation. Verify the fixture and reference marks.',
    ...(all.records.length
      ? [
          'Reconcile assigned holes against completed work before copper processing. Skip existing and excluded holes. ' +
            fallback,
          'Verify the actual hole count, diameters and positions. Resolve discrepancies before continuing.',
        ]
      : ['The project confirms no holes.']),
    ...(r.sides.includes('top') ? ['Review top copper removal in the common frame.'] : []),
    ...(fit
      ? [
          'Stop and flip once ' +
            fit.flip +
            '. Verify the three reference marks and repeat registration on the physical board.',
          'Review bottom copper removal. The bottom SVG already includes the flip. Do not mirror it again.',
        ]
      : []),
    'Verify all planned plating, rivets and wire connections. Drilling alone does not create electrical continuity.',
    'Test for opens, shorts and interlayer continuity. Record results against this snapshot.',
  ];
  const clean = (text: string) => text.replace(/[\r\n\t]/g, ' ');
  const summary = [
    review,
    'Project ' + p.id + ' · revision ' + p.revision + ' · snapshot ' + p.snapshot,
    p.machine + ' · ' + p.lens + ' mm field · ' + p.thickness + ' mm substrate · ' + p.foil + ' µm copper',
    'Material ' + clean(p.material || 'unspecified') + ' · lot ' + clean(p.lot || 'unspecified'),
    ...(p.stock ? ['Stock ' + clean(p.stock.id) + ' · revision ' + clean(p.stock.revision)] : []),
    'SVG frame ' + frame.width + ' × ' + frame.height + ' mm. Preserve full size and shared origin.',
    'CSV coordinates in mm, ' + basis + '. The correction is already included in x_mm and y_mm.',
    'holes.csv lists all ' +
      all.records.length +
      ' decisions. external-only.csv lists nominal diameters and slot widths.',
    count('external') +
      ' external · ' +
      count('uv') +
      ' UV proposals · ' +
      count('existing') +
      ' existing · ' +
      count('exclude') +
      ' excluded',
    ...(fit
      ? [
          fit.nominal
            ? 'Nominal flip only. No fixture measurements.'
            : 'Maximum registration residual ' +
              fit.maximum_residual_mm!.toFixed(4) +
              ' mm. Rotation ' +
              (Math.abs(fit.angle_degrees) < 0.0005 ? 0 : fit.angle_degrees).toFixed(3) +
              '°. Center shift ΔX ' +
              fit.center_shift_mm!.x.toFixed(4) +
              ' mm, ΔY ' +
              fit.center_shift_mm!.y.toFixed(4) +
              ' mm.',
        ]
      : []),
    ...(p.notes.trim() ? ['', 'Handoff notes:', p.notes, ''] : []),
    'See manifest.json for source mapping, notes, registration and individual hole decisions.',
    '',
    ...order.map((step, i) => i + 1 + '. ' + step),
  ];
  const manifest = {
    basis,
    board_bounds: r.faces.top.bounds,
    copper: r.sides.map((side) => ({ side, ...p[side] })),
    drilling: {
      minimum_clearance: p.drilling.clearance,
      minimum_ring: p.drilling.ring,
      no_holes: p.drilling.noHoles,
      offset: p.drilling.offset,
    },
    fallback,
    foil_um: p.foil,
    format: 'beam-pcb-handoff-v1',
    frame,
    holes: all.records,
    layers: r.board.layers.map(({ info, name, role }) => ({ info, name, role })),
    lens_mm: p.lens,
    lot: p.lot,
    machine: p.machine,
    material: p.material,
    name: p.name,
    notes: p.notes,
    order,
    productionAuthorized: false,
    project_id: p.id,
    registration: fit,
    review,
    revision: p.revision,
    sides: r.sides,
    snapshot: p.snapshot,
    stock: p.stock ? { id: p.stock.id, revision: p.stock.revision, unused: r.stock?.unused } : null,
    svg_coordinates: 'x = CAD x minus frame left, y = frame top minus CAD y. Bottom uses registered coordinates.',
    thickness_mm: p.thickness,
    units: 'mm',
  };

  add('summary.txt', summary.join('\n') + '\n');
  add('manifest.json', JSON.stringify(manifest, null, 2));
  add('project.beampcb', saveProject(p));
  add('holes.csv', all.csv);
  add('external-only.csv', external.csv);
  for (const side of r.sides) {
    add('removal-' + side + '.svg', removalSvg(p, r, side));
  }

  if (r.drills.uv.length) {
    add('UV-PROPOSAL-ONLY.svg', renderSvg(r.drills.uv, frame, 'UV PROPOSAL ONLY · ' + p.snapshot + ' · ' + fallback));
  }

  zip.file('SHA256SUMS.txt', checksums.join('\n') + '\n');

  return zip.generateAsync({ compression: 'DEFLATE', type: 'blob' });
}

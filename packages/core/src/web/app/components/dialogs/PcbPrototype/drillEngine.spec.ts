import { compile } from './compile';
import { inspectDrills, prepareRows, validateDrilling } from './drillEngine';
import { defaultAssignment, defaultDrilling } from './drilling';
import { computeGeometry } from './geometry';
import { newProject } from './project';
import { parseBoard } from './reader';
import sensor from './sensor.json';
import { sensorStock } from './stock/model';
import type { Hole } from './types';

function example() {
  const project = newProject(sensor, 'Sensor');

  project.alignment.references = [
    { x: 4, y: 6 },
    { x: 32, y: 6 },
    { x: 4, y: 18 },
  ];
  project.alignment.nominal = true;
  for (const row of prepareRows(parseBoard(sensor), project.drilling)) {
    if (row.hole.intent === 'PTH') project.drilling.edits[row.index] = { ...row.assignment, connection: 'plating' };
  }

  return project;
}

const npth: Hole = { diameter: 0.5, intent: 'NPTH', tool: 'T1', x: 10, y: 9 };

function fixture(holes: Hole[]) {
  const project = newProject(sensor, 'Fixture');
  const board = parseBoard(sensor);

  board.layers = board.layers.filter((l) => l.role !== 'drill');
  board.layers.push({ holes, info: '', name: 'holes.drl', primitives: [], role: 'drill' });

  const run = () =>
    inspectDrills(
      prepareRows(board, project.drilling),
      [],
      project,
      board,
      {
        bottom: computeGeometry(board.layers, 'bottom', project.bottom),
        top: computeGeometry(board.layers, 'top', project.top),
      },
      ['top', 'bottom'],
    );

  return { board, project, run };
}

describe('PCB drill plan', () => {
  it('retains every source hit and asks for connection work on all eight PTHs', () => {
    const p = newProject(sensor, 'Sensor');
    const { issues, rows } = compile(p).drills;

    expect(rows).toHaveLength(10);
    expect(rows[0]).toMatchObject({ connection: 'unassigned', index: 0, route: 'external', source: 'Sensor-PTH.drl' });
    expect(rows[9]).toMatchObject({ connection: 'none', index: 9, route: 'external', source: 'Sensor-NPTH.drl' });
    expect(issues.map((i) => i.hole)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(compile(example()).issues).toEqual([]);
  });

  it('checks both source pads, retaining nominal coordinates and actual positions', () => {
    const p = example();

    p.drilling.offset.x = 0.4;
    expect(compile(p).drills.issues).toHaveLength(0);
    p.drilling.offset.x = 0.41;
    expect(compile(p).drills.issues.some((i) => i.message.includes('ring'))).toBe(true);
    p.drilling.offset.x = 1.5;

    const { issues, rows } = compile(p).drills;

    expect(rows[0].original.x).toBe(4);
    expect(rows[0].hole.x).toBe(5.5);
    for (const side of ['top', 'bottom']) {
      const conflicts = issues.filter((i) => i.side === side && i.message.includes('PTH ring'));

      expect(conflicts.map((i) => i.hole)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
      expect(conflicts[0].points).toEqual([rows[0].hole]);
    }
  });

  it('adds measured registration uncertainty only to bottom checks', () => {
    const p = example();

    p.drilling.ring = 0.49;
    p.alignment.nominal = false;
    p.alignment.measured = [
      { x: 32, y: 6 },
      { x: 4, y: 6 },
      { x: 32.09, y: 18 },
    ];

    const { issues } = compile(p).drills;

    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((i) => i.side === 'bottom')).toBe(true);
  });

  it('uses corrected UV diameter for proposals and the largest diameter for safety margins', () => {
    const p = example();
    const edit = p.drilling.edits[0];

    edit.route = 'uv';
    edit.correction = 0.2;

    const report = compile(p).drills;

    expect(report.issues).toEqual([]);
    expect(report.uv).toHaveLength(1);
    expect(report.uv[0][0]).toEqual({ x: 4.5, y: 6 });
    expect(report.rows[0].hole.diameter).toBe(0.8);
    expect(report.rows[0].rings.top).toBeCloseTo(0.4);
    edit.correction = -0.2;
    expect(compile(p).drills.rows[0].rings.top).toBeCloseTo(0.5);
    edit.correction = -0.8;
    expect(compile(p).drills.uv).toEqual([]);
    edit.correction = 0;
    p.machine = 'MOPA';
    expect(compile(p).drills.issues[0].message).toMatch(/MOPA/);
  });

  it('locks matched stock and withholds all UV geometry on a stock mismatch', () => {
    const p = example();

    p.stock = sensorStock;
    p.drilling.edits[0].route = 'uv';

    const report = compile(p).drills;

    expect(report.issues).toEqual([]);
    expect(report.rows[0]).toMatchObject({ connection: 'existing', route: 'existing' });
    expect(report.uv).toEqual([]);
    p.drilling.offset.x = 0.05;
    expect(compile(p).drills.issues[0].message).toMatch(/stock/);
    expect(compile(p).drills.uv).toEqual([]);
  });

  it('requires an explicit no-hole decision and reasons for exclusions and changes of intent', () => {
    const empty = fixture([]);

    expect(empty.run().issues).toHaveLength(1);
    empty.project.drilling.noHoles = true;
    expect(empty.run().issues).toEqual([]);

    const { project, run } = fixture([{ ...npth, intent: 'unknown' }]);

    expect(run().issues[0].message).toMatch(/intent/);

    const edit = defaultAssignment(npth);

    project.drilling.edits[0] = edit;
    expect(run().issues[0].message).toMatch(/verified/);
    edit.route = 'exclude';
    expect(run().issues.some((i) => i.message.includes('exclusion'))).toBe(true);
    edit.reason = 'Nonplated CAD construction mark';
    expect(run().issues).toEqual([]);
  });

  it('detects identical hits until one source is explicitly excluded', () => {
    const { project, run } = fixture([npth, npth]);

    expect(run().issues.map((i) => i.hole)).toEqual([0, 1]);
    project.drilling.edits[1] = { ...defaultAssignment(npth), reason: 'Duplicate source', route: 'exclude' };
    expect(run().issues).toEqual([]);
  });

  it('checks the entire slot sweep for copper, crossing slots, board edges and route restrictions', () => {
    const slot = { ...npth, end: { x: 10, y: 15 } };
    const { project, run } = fixture([slot, { ...npth, end: { x: 12, y: 12 }, x: 8, y: 12 }]);

    project.drilling.edits[0] = { ...defaultAssignment(slot), route: 'uv' };
    project.drilling.offset = { x: 0.1, y: 0.2 };

    const { issues, rows, uv } = run();

    expect(uv).toEqual([]);
    expect(rows[0].hole.end).toEqual({ x: 10.1, y: 15.2 });
    expect(rows[0].original.end).toEqual({ x: 10, y: 15 });
    expect(issues.some((i) => i.message.includes('overlapping'))).toBe(true);
    expect(issues.some((i) => i.message.includes('slots'))).toBe(true);
    expect(issues.some((i) => i.message.includes('NPTH copper clearance') && i.side === 'top')).toBe(true);
    expect(fixture([{ ...npth, end: { x: 38, y: 10 } }]).run().rows[0].edge).toBeLessThan(0);
  });

  it('validates saved drill edits and numerical bounds', () => {
    const d = defaultDrilling();

    expect(validateDrilling(d)).toBe(true);
    expect(validateDrilling({ ...d, ring: 0 })).toBe(false);
    expect(validateDrilling({ ...d, offset: { x: 0, y: -1001 } })).toBe(false);
    expect(validateDrilling({ ...d, edits: { '-1': defaultAssignment(npth) } })).toBe(false);
    expect(validateDrilling({ ...d, edits: { 0: { ...defaultAssignment(npth), correction: 1.01 } } })).toBe(false);
    expect(validateDrilling({ ...d, edits: { 0: { ...defaultAssignment(npth), reason: 'a'.repeat(201) } } })).toBe(
      false,
    );
  });
});

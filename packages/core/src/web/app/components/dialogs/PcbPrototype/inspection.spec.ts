import { compile, outputFace } from './compile';
import { defaultAssignment } from './drilling';
import { containsPoint } from './geometry';
import { groupChecks, inspection } from './inspection';
import { newProject, revise } from './project';
import { outerName } from './reader/archive';
import sensor from './sensor.json';
import { sensorStock } from './stock/model';

it('keeps absolute Electron paths out of project names', () => {
  expect(outerName(new File([], '/Users/ee/board.zip'))).toBe('board.zip');
  expect(outerName(new File([], String.raw`C:\Users\ee\board.zip`))).toBe('board.zip');
});

it('aggregates PTH assignments without discarding the per-hole evidence', () => {
  const p = newProject(sensor, 'test');
  const result = compile(p);

  expect(result.drills.issues).toHaveLength(8);
  expect(groupChecks(result).filter((i) => i.step === 'holes')).toMatchObject([{ group: true, hole: 0 }]);
  expect(groupChecks(result).find((i) => i.step === 'holes')?.holeIndices).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(groupChecks(result).find((i) => i.step === 'holes')?.points).toHaveLength(8);
});

it('clears the NPTH margin even on isolated stock, without cutting through protected areas', () => {
  const p = newProject(sensor, 'test');

  p.top.mode = 'isolation';
  p.stock = sensorStock;

  const r = compile(p);

  expect(r.issues.map((i) => i.step)).toEqual(['alignment']);
  expect(containsPoint(r.faces.top.removal, { x: 4.09, y: 21 })).toBe(true);
  expect(containsPoint(r.faces.top.removal, { x: 4.13, y: 21 })).toBe(false);
  p.top.zones = [
    [
      { x: 4.01, y: 20.9 },
      { x: 4.07, y: 20.9 },
      { x: 4.07, y: 21.1 },
      { x: 4.01, y: 21.1 },
    ],
  ];

  const blocked = compile(p);

  expect(containsPoint(blocked.faces.top.removal, { x: 4.05, y: 21 })).toBe(false);
  expect(blocked.issues.some((i) => i.hole === 8)).toBe(true);
});

it('reviews the same registered passes it exports, including a shifted fixture', () => {
  const p = newProject(sensor, 'test');

  p.stock = sensorStock;
  p.alignment.references = [
    { x: 4, y: 6 },
    { x: 32, y: 6 },
    { x: 4, y: 18 },
  ];
  p.alignment.measured = [
    { x: 35, y: 6 },
    { x: 7, y: 6 },
    { x: 35, y: 18 },
  ];

  const r = compile(p);
  const scene = inspection(p, r, 'bottom', true);

  expect(scene.geometry.bounds).toEqual(outputFace(p, r, 'bottom').bounds);
  expect(scene.geometry.removal).toEqual(outputFace(p, r, 'bottom').polygons);
  expect(scene.holes[0].x).toBeCloseTo(35);
  expect(inspection(p, r, 'bottom', false).holes[0].x).toBe(4);

  const shifted = revise(p, { drilling: { ...p.drilling, offset: { x: 1, y: 0 } } });

  expect(shifted.alignment.references[0].x).toBeNull();
  p.drilling.edits[8] = { ...defaultAssignment(r.holes[8]), reason: 'Omit for prototype', route: 'exclude' };
  expect(inspection(p, compile(p), 'top', true).rows).toHaveLength(9);
});

it('does not carry UV instructions into a new setup', () => {
  const p = newProject(sensor, 'test');
  const hit = compile(p).holes[0];

  p.drilling.edits[0] = { ...defaultAssignment(hit), connection: 'rivet', correction: 0.08, route: 'uv' };

  const q = revise(p, { lens: 220, machine: 'MOPA' });

  expect(q.drilling.edits[0]).toMatchObject({ connection: 'rivet', correction: 0, route: 'external' });
  expect(p.drilling.edits[0].route).toBe('uv');
});

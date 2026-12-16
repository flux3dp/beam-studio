import { defaultAssignment } from './drilling';
import { compile, outputFace } from './compile';
import { loadProject, newProject, revise, saveProject } from './project';
import sensor from './sensor.json';
import { sensorStock } from './stock/model';

const make = () => {
  const p = newProject(sensor, 'sensor');

  p.alignment.references = [
    { x: 4, y: 6 },
    { x: 32, y: 6 },
    { x: 4, y: 18 },
  ];
  p.alignment.nominal = true;

  const { holes } = compile(p);

  holes.forEach((h, i) => {
    if (h.intent === 'PTH') p.drilling.edits[i] = { ...defaultAssignment(h), connection: 'plating' };
  });

  return p;
};

describe('PCB project pipeline', () => {
  it('keeps one view frame, independently of the chosen side or polarity of removal', () => {
    const p = make();
    const r = compile(p);

    expect(r.issues).toEqual([]);
    expect(outputFace(p, r, 'top').bounds).toEqual({ height: 24, width: 36, x: 0, y: 0 });

    const back = outputFace(p, r, 'bottom');

    expect(back.bounds).toEqual(outputFace(p, r, 'top').bounds);

    const old = r.faces.bottom.removal[0][0];

    expect(back.polygons[0][0]).toEqual({ x: 36 - old.x, y: old.y });
  });
  it('blocks bad registration or out-of-field data and never recenters a measured back', () => {
    const p = make();

    p.alignment.nominal = false;
    expect(compile(p).issues.some((i) => i.step === 'alignment')).toBe(true);
    p.alignment.measured = [
      { x: 33, y: 6 },
      { x: 5, y: 6 },
      { x: 33, y: 18 },
    ];

    const r = compile(p);

    expect(r.issues).toEqual([]);

    const pass = outputFace(p, r, 'bottom');

    expect(pass.bounds).toEqual(outputFace(p, r, 'top').bounds);
    expect(pass.polygons[0][0].x).toBeCloseTo(37 - r.faces.bottom.removal[0][0].x, 6);
    p.alignment.measured.forEach((pt) => {
      pt.x = pt.x! + 30;
    });
    expect(compile(p).issues.some((i) => i.message.includes('lens'))).toBe(true);
  });
  it('matches eight preplated holes and changes the snapshot on every edit', () => {
    const p = make();
    const q = revise(p, { stock: sensorStock });
    const r = compile(q);

    expect(r.stock?.existing).toHaveLength(8);
    expect(r.issues.map((i) => i.step)).toEqual(['alignment']);
    expect(q.snapshot).not.toEqual(p.snapshot);
    expect(q.alignment.nominal).toEqual(false);
  });
  it('does not restore a fixture fit, review ID or assumed handoff after reload', () => {
    const p = make();

    p.notes = 'Use test panel';

    const q = loadProject(saveProject(p));

    expect(q.id).toEqual(p.id);
    expect(q.snapshot).not.toEqual(p.snapshot);
    expect(q.recheckNotes).toBe(true);
    expect(q.alignment.nominal).toBe(false);
    expect(() => loadProject(saveProject({ ...p, lens: 220 }))).toThrow();
  });
});

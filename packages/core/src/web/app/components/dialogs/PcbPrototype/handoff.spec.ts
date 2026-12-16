import { createHash } from 'crypto';

import JSZip from 'jszip';

import { compile, outputFace } from './compile';
import { defaultAssignment } from './drilling';
import { renderSvg } from './geometry/export';
import { buildHandoff, holeCsv } from './handoff';
import { newProject, revise, saveProject } from './project';
import sensor from './sensor.json';
import { sensorStock } from './stock/model';

function example() {
  const p = newProject(sensor, '../../board.svg');

  p.lot = 'Test lot';
  p.material = 'Fixture';
  p.notes = 'Review the board dimensions.';
  p.alignment.references = [
    { x: 4, y: 6 },
    { x: 32, y: 6 },
    { x: 4, y: 18 },
  ];
  p.alignment.measured = [
    { x: 33, y: 6 },
    { x: 5, y: 6 },
    { x: 33, y: 18 },
  ];
  compile(p).holes.forEach((h, i) => {
    p.drilling.edits[i] = { ...defaultAssignment(h), connection: h.intent === 'PTH' ? 'plating' : 'unassigned' };
  });

  return p;
}

const read = (zip: JSZip, name: string) => zip.file(name)!.async('string');

function parseCsv(text: string) {
  const [header, ...rows] = text.trimEnd().split('\r\n');
  const keys = header.split(',');

  return rows.map((row) => {
    const values = Array.from((row + ',').matchAll(/(?:"((?:[^"]|"")*)"|([^,]*)),/g), (m) =>
      (m[1] ?? m[2]).replaceAll('""', '"'),
    );

    expect(values.length).toBe(keys.length);

    return Object.fromEntries(keys.map((key, i) => [key, values[i]]));
  });
}

describe('PCB engineering handoff', () => {
  it('uses one registered frame, snapshot and nominal fallback without emitting machine files', async () => {
    const p = example();

    p.drilling.edits[0] = { ...p.drilling.edits[0], correction: 0.05, route: 'uv' };
    p.drilling.edits[8] = { ...p.drilling.edits[8], reason: 'Optional mounting', route: 'exclude' };

    const r = compile(p);

    expect(r.issues).toEqual([]);

    const zip = await JSZip.loadAsync(await buildHandoff(p, r));

    expect(Object.keys(zip.files).sort()).toEqual(
      [
        'summary.txt',
        'manifest.json',
        'project.beampcb',
        'holes.csv',
        'external-only.csv',
        'removal-top.svg',
        'removal-bottom.svg',
        'UV-PROPOSAL-ONLY.svg',
        'SHA256SUMS.txt',
      ].sort(),
    );

    const manifest = JSON.parse(await read(zip, 'manifest.json')) as { holes: Array<{ hole_id: string }> };

    expect(manifest).toMatchObject({
      frame: { height: 70, width: 70, x: -17, y: -23 },
      lot: p.lot,
      material: p.material,
      notes: p.notes,
      productionAuthorized: false,
      registration: { axis: 'x', maximum_residual_mm: 0, measured: p.alignment.measured },
      snapshot: p.snapshot,
    });
    expect(await read(zip, 'project.beampcb')).toEqual(saveProject(p));
    expect(await read(zip, 'summary.txt')).toContain('Never drill both');

    const all = parseCsv(await read(zip, 'holes.csv'));
    const external = parseCsv(await read(zip, 'external-only.csv'));

    expect(all.map((row) => row.hole_id)).toEqual(manifest.holes.map((row) => row.hole_id));
    expect(all[0]).toMatchObject({
      diameter_mm: '0.85',
      nominal_diameter_mm: '0.8',
      route: 'uv',
      snapshot: p.snapshot,
      status: 'uv_proposal_only',
    });
    expect(external[0]).toMatchObject({
      diameter_mm: '0.8',
      hole_id: all[0].hole_id,
      route: 'external',
      status: 'external_fallback_instead_of_uv',
      uv_correction_mm: '',
    });
    expect(external.map((row) => row.hole_id)).not.toContain(all[8].hole_id);
    expect(external.length).toBe(9);
    for (const side of r.sides) {
      const svg = await read(zip, 'removal-' + side + '.svg');
      const face = outputFace(p, r, side);

      expect(svg).toContain(p.snapshot);
      expect(svg.replace(/<title>.*<\/title>/, '<title></title>')).toEqual(renderSvg(face.polygons, face.bounds, ''));
    }

    const uv = await read(zip, 'UV-PROPOSAL-ONLY.svg');

    expect(uv).toContain('UV PROPOSAL ONLY');
    expect(uv).toContain('viewBox="0 0 70 70"');
    expect(uv).toContain('M21.425,41');

    const sums = (await read(zip, 'SHA256SUMS.txt')).trim().split('\n');

    expect(sums.length).toBe(Object.keys(zip.files).length - 1);
    for (const line of sums) {
      const [digest, name] = line.split('  ');

      expect(
        createHash('sha256')
          .update(await read(zip, name))
          .digest('hex'),
      ).toBe(digest);
    }
  });

  it('omits existing stock holes from external work and omits unused UV artwork', async () => {
    const p = example();

    p.stock = sensorStock;
    p.alignment.measured = [
      { x: null, y: null },
      { x: null, y: null },
      { x: null, y: null },
    ];
    p.alignment.nominal = true;

    const r = compile(p);
    const zip = await JSZip.loadAsync(await buildHandoff(p, r));

    expect(zip.file('UV-PROPOSAL-ONLY.svg')).toBeNull();

    const rows = parseCsv(holeCsv(p, r));

    expect(rows.filter((row) => row.existing_stock === 'yes')).toHaveLength(8);
    expect(parseCsv(holeCsv(p, r, true)).map((row) => row.hole_id)).toEqual([rows[8].hole_id, rows[9].hole_id]);
    expect(JSON.parse(await read(zip, 'manifest.json'))).toMatchObject({ registration: { maximum_residual_mm: null } });
  });

  it('retains both slot ends and offsets, while escaping user text and file names', () => {
    const p = example();

    p.drilling.offset = { x: 0.1, y: 0.05 };
    p.sources = p.sources.map((source) =>
      source.name.endsWith('NPTH.drl')
        ? {
            name: '=bad,formula-NPTH.drl',
            text: source.text.replace('X3.000Y21.000', 'X3.000Y21.000G85X5.000Y21.000'),
          }
        : source,
    );
    p.drilling.edits[8].reason = '\t +SUM(1,2)\r\n"wrapped"';

    const r = compile(p);

    expect(r.issues).toEqual([]);

    const row = parseCsv(holeCsv(p, r, true))[8];

    expect(row).toMatchObject({
      end_x_mm: '5.1',
      end_y_mm: '21.05',
      shape: 'slot',
      source: "'=bad,formula-NPTH.drl",
      source_end_x_mm: '5',
      source_end_y_mm: '21',
      source_x_mm: '3',
      source_y_mm: '21',
      x_mm: '3.1',
      y_mm: '21.05',
    });
    expect(row.reason).toMatch(/^'\s+\+SUM\(1,2\)\s+"wrapped"$/);
  });

  it('rejects stale or blocked exports before writing any files', async () => {
    const p = example();
    const r = compile(p);

    expect(() => holeCsv(revise(p, { name: 'changed' }), r)).toThrow(/revision/);
    await expect(buildHandoff(p, { ...r, issues: [{ message: 'Blocked', step: 'files' }] })).rejects.toThrow(/issues/);
    r.drills.rows[1].index = 0;
    expect(() => holeCsv(p, r)).toThrow(/drill ID/);
  });

  it('keeps a header-only CSV and omits the flip for a confirmed single-sided board without holes', async () => {
    const p = newProject(
      sensor.filter((s) => s.name.includes('F_Cu') || s.name.includes('Edge_Cuts')),
      'single',
    );

    p.drilling.noHoles = true;

    const r = compile(p);
    const zip = await JSZip.loadAsync(await buildHandoff(p, r));

    expect(zip.file('removal-bottom.svg')).toBeNull();
    expect(parseCsv(await read(zip, 'holes.csv'))).toEqual([]);
    expect(await read(zip, 'summary.txt')).not.toContain('flip once');
    expect(JSON.parse(await read(zip, 'manifest.json'))).toMatchObject({
      holes: [],
      registration: null,
      sides: ['top'],
    });
  });
});

import JSZip from 'jszip';

import sensor from '../sensor.json';

import { parseBoard, readBoard } from './index';

const gerber = (body: string, name = 'test.gtl') => ({
  name,
  text: '%FSLAX24Y24*%\n%MOMM*%\n%ADD10C,0.2*%\nD10*\n' + body + '\nM02*',
});

const outline = gerber('X0Y0D02*X100000D01*Y100000D01*X0Y0D02*Y100000D01*X100000D01*', 'test.gko');
const top = gerber('X50000Y50000D03*');
const holes = (program: string) => ({ name: 'a-PTH.drl', text: 'M48\n' + program + '\nM30' });

describe('PCB source reader', () => {
  test('imports a single ZIP with relative paths and preserves the sample board coordinates', async () => {
    const zip = new JSZip();

    for (const { name, text } of sensor) zip.file('folder/' + name, text);

    const bytes = await zip.generateAsync({ type: 'arraybuffer' });
    const file = Object.assign(new File([], 'sample.zip'), { arrayBuffer: async () => bytes });
    const board = await readBoard([file]);

    expect(board.issues).toEqual([]);
    expect(board.layers.map((l) => l.role)).toEqual(['top', 'bottom', 'outline', 'drill', 'drill']);
    expect(board.layers[2].primitives[0].polygons[0]).toContainEqual({ x: 33, y: 24 });
    expect(board.layers[3].holes).toHaveLength(8);
    expect(board.layers[3].holes[0]).toEqual({ diameter: 0.8, intent: 'PTH', tool: 'T01', x: 4, y: 6 });
    expect(board.layers[4].holes).toHaveLength(2);
    expect(board.layers[4].holes[0].intent).toBe('NPTH');
  });

  test('rejects untrusted ZIP paths', async () => {
    const zip = new JSZip();

    zip.file('../broken.gtl', top.text);

    const bytes = await zip.generateAsync({ type: 'arraybuffer' });

    await expect(
      readBoard([Object.assign(new File([], 'test.zip'), { arrayBuffer: async () => bytes })]),
    ).rejects.toThrow(/path/);
  });

  test('resolves Job paths relative to their directory and rejects mismatched X2 data', () => {
    const job = {
      name: 'x/a.gbrjob',
      text: JSON.stringify({ FilesAttributes: [{ FileFunction: 'Copper,L1,Top', Path: 'raw.gbr' }] }),
    };
    const raw = { ...top, name: 'x/raw.gbr' };

    expect(parseBoard([job, raw, outline]).issues).toEqual([]);
    raw.text = '%TF.FileFunction,Copper,L2,Bot*%' + raw.text;
    expect(parseBoard([job, raw, outline]).issues.join()).toMatch(/Conflicting/);
  });

  test('requires deliberate assignment of ambiguous artwork, preserving reference restrictions', () => {
    const raw = { ...top, name: 'art.gbr' };

    expect(parseBoard([raw, outline]).issues.join()).toMatch(/Assign/);
    expect(parseBoard([raw, outline], { 'art.gbr': 'top' }).issues).toEqual([]);
    raw.text = '%TF.FileFunction,Soldermask,Top*%' + raw.text;
    expect(parseBoard([raw, outline], { 'art.gbr': 'top' }).issues.join()).toMatch(/Reference/);
  });

  test('stitches unordered segments, tracks clear exposures, regions and full circles', () => {
    const body = 'X10000Y10000D03*%LPC*%G36*X20000Y10000D02*G75*G03X20000Y10000I-10000J0D01*G37*%LPD*%X30000D03*';
    const board = parseBoard([gerber(body), outline]);

    expect(board.issues).toEqual([]);
    expect(board.layers[0].primitives.map((p) => p.clear)).toEqual([false, true, false]);
    expect(board.layers[0].primitives[1].polygons[0].length).toBeGreaterThan(32);
    expect(board.layers[1].primitives[0].polygons[0]).toHaveLength(4);
  });

  test('supports additive macros and repeats while retaining each exposure in order', () => {
    const body = '%AMTest*1,1,$1+$1,0,0,0*%%ADD11Test,0.5*%%SRX2Y1I2J0*%D11*X20000Y30000D03*%SR*%';
    const board = parseBoard([gerber(body), outline]);

    expect(board.issues).toEqual([]);
    expect(board.layers[0].primitives[1].polygons[0][0]).toEqual({ x: 4.5, y: 3 });
  });

  test('reports positions for unsupported commands and open profiles', () => {
    expect(parseBoard([gerber('G91*'), outline]).issues.join()).toMatch(/test.gtl.*Line 5.*G91/);
    expect(parseBoard([top, gerber('X0Y0D02*X10D01*', 'test.gko')]).issues.join()).toMatch(/Open.*0,0/);
    expect(parseBoard([top, outline, gerber('X0Y0D03*', 'other.gtl')]).issues.join()).toMatch(/Multiple top/);
  });

  test('parses inch slots, LZ and TZ without rescaling or shifting', () => {
    const program = 'INCH,LZ,00.0000\nT1C0.04\n%\nT1\nX01Y005G85X02Y005';
    const result = parseBoard([top, outline, holes(program)]);

    expect(result.issues).toEqual([]);
    expect(result.layers[2].holes[0]).toMatchObject({ end: { x: 50.8, y: 12.7 }, x: 25.4, y: 12.7 });

    const tz = holes('METRIC,TZ,000.000\nT1C0.8\n%\nT1\nX1234Y5000');

    expect(parseBoard([tz]).layers[0].holes[0]).toMatchObject({ x: 1.234, y: 5 });
  });

  test('requires explicit fixed drill format and rejects duplicate tool definitions', () => {
    const raw = holes('METRIC,TZ\nT1C0.8\n%\nT1\nX1234Y5000');

    expect(parseBoard([raw]).issues.join()).toMatch(/Ambiguous/);
    expect(parseBoard([raw], {}, { [raw.name]: 'mm 3:3 TZ' }).layers[0].holes[0].x).toBe(1.234);
    expect(parseBoard([holes('METRIC\nT1C0.8\nT01C1.0')]).issues.join()).toMatch(/Duplicate/);
  });

  test('keeps KiCad tool plating separate and converts linear routing to a slot', () => {
    const file = {
      name: 'mixed.xnc',
      text: [
        'M48',
        '; #@! TF.FileFunction,MixedPlating,1,2',
        'METRIC',
        '; #@! TA.AperFunction,Plated,PTH,ViaDrill',
        'T1C0.4',
        '; #@! TA.AperFunction,NonPlated,NPTH,MechanicalDrill',
        'T2C1.0',
        '%',
        'G90',
        'T1',
        'X4.5Y-8.2',
        'T2',
        'G00X2.0Y-4.0',
        'M15',
        'G01X6.0Y-4.0',
        'M16',
        'G05',
        'M30',
      ].join('\n'),
    };
    const board = parseBoard([top, outline, file]);

    expect(board.issues).toEqual([]);
    expect(board.layers[2].holes).toEqual([
      { diameter: 0.4, intent: 'PTH', tool: 'T01', x: 4.5, y: -8.2 },
      { diameter: 1, end: { x: 6, y: -4 }, intent: 'NPTH', tool: 'T02', x: 2, y: -4 },
    ]);
  });

  test('blocks mixed X2 revisions and coordinate origins', () => {
    const a = { ...top, text: '%TF.ProjectId,Board,1,A*%%TF.SameCoordinates,A*%' + top.text };
    const b = { ...outline, text: '%TF.ProjectId,Board,1,B*%%TF.SameCoordinates,B*%' + outline.text };
    const board = parseBoard([a, b]);

    expect(board.issues.join()).toMatch(/revisions/);
    expect(board.issues.join()).toMatch(/origins/);
  });

  test('blocks inner layers, negative artwork, and incomplete programs', () => {
    const inner = { ...top, text: 'G04 #@! TF.FileFunction,Copper,L2,Inr*' + top.text };
    const negative = { ...top, text: '%TF.FilePolarity,Negative*%' + top.text };

    expect(parseBoard([inner, outline], { 'test.gtl': 'top' }).issues.join()).toMatch(/Inner/);
    expect(parseBoard([negative, outline]).issues.join()).toMatch(/negative/);
    expect(parseBoard([{ ...top, text: top.text.slice(0, -4) }, outline]).issues.join()).toMatch(/Incomplete/);
  });

  test('supports imperial and suppressed trailing zeros with obround flashes', () => {
    const source = { name: 'a.gtl', text: '%FSTAX24Y24*%%MOIN*%%ADD10O,0.1X0.02*%D10*X01Y-02D03*M02*' };
    const board = parseBoard([source, outline]);

    expect(board.issues).toEqual([]);

    const points = board.layers[0].primitives[0].polygons[0];

    expect(Math.max(...points.map((p) => p.x))).toBeCloseTo(25.4 * 1.05);
    expect(Math.max(...points.map((p) => p.y))).toBeCloseTo(-25.4 * 1.99);
  });

  test('enforces the ZIP expansion limit and validates entry checksums', async () => {
    const zip = new JSZip();

    zip.file('board.gtl', top.text);

    const bytes = await zip.generateAsync({ type: 'arraybuffer' });
    const view = new DataView(bytes);
    const directory = view.getUint32(bytes.byteLength - 6, true);
    const file = Object.assign(new File([], 'test.zip'), { arrayBuffer: async () => bytes });

    view.setUint32(directory + 16, 0, true);
    await expect(readBoard([file])).rejects.toThrow(/checksum/);
    view.setUint32(directory + 24, 11 * 1024 * 1024, true);
    await expect(readBoard([file])).rejects.toThrow(/10 MiB/);
  });

  test('keeps internal arc cutouts separate from the outline', () => {
    const cutout = 'G75*X50000Y60000D02*G02X50000Y60000I0J-10000D01*';
    const source = { ...outline, text: outline.text.replace('M02*', cutout + 'M02*') };
    const board = parseBoard([top, source]);

    expect(board.issues).toEqual([]);
    expect(board.layers[1].primitives[0].polygons).toHaveLength(2);
  });

  test('blocks silent omission of recognized drill files', () => {
    const source = holes('METRIC\nT1C0.8\n%\nT1\nX1.0Y2.0');

    expect(parseBoard([top, outline, source], { [source.name]: 'reference' }).issues.join()).toMatch(
      /Recognized drill/,
    );
  });
});

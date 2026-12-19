// Exercise the browser's converter with real ASCII DXF records, including
// the parser and the common expansion used for preview and final import.
const converter = require('../../../../../../public/js/lib/dxf2svg.js');

type Records = Array<number | string>;

function convert(entities: Records, definitions: Records = [], scale = 1) {
  const drawing = [...definitions, 0, 'SECTION', 2, 'ENTITIES', ...entities, 0, 'ENDSEC', 0, 'EOF', ''].join('\n');

  return converter.toSVG(converter.parseString(drawing), scale);
}

const line = (layer: string, x = 0) => [0, 'LINE', 8, layer, 10, x, 20, 0, 11, x + 1, 21, 1];
const reversed = [210, 0, 220, 0, 230, -1];

describe('DXF layer and block resolution', () => {
  const table = [
    [0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER'],
    [0, 'LAYER', 2, 'Parts', 62, 1],
    [0, 'LAYER', 2, 'Etch', 62, 4, 420, 0x123456],
    [0, 'ENDTAB', 0, 'ENDSEC'],
  ].flat();

  it('groups by the canonical name and resolves BYLAYER and true color', () => {
    const entities = [
      [...line('parts'), 62, 256],
      line('PARTS', 2),
      line('Etch'),
      [...line('RGB'), 62, 1, 420, 0x1456ba],
      [...line('Black'), 62, 1, 420, 0],
    ].flat();
    const { outputLayers } = convert(entities, table);

    expect(Object.keys(outputLayers)).toEqual(['Parts', 'Etch', 'RGB', 'Black']);
    expect(outputLayers.Parts.paths).toHaveLength(2);
    expect(outputLayers.Parts.rgbCode).toBe('#FF0000');
    expect(outputLayers.Etch.rgbCode).toBe('#123456');
    expect(outputLayers.RGB.rgbCode).toBe('#1456BA');
    expect(outputLayers.Black.rgbCode).toBe('#000000');
  });

  it('retains first occurrence order across text, numeric layer names and repeated geometry', () => {
    const label = [0, 'TEXT', 8, 'Note', 10, 0, 20, 0, 40, 2, 1, 'A'];
    const { layerNames, svg } = convert([
      ...line('Score'),
      ...label,
      ...line('12'),
      ...line('Cut'),
      ...line('Score', 5),
    ]);

    expect(layerNames).toEqual(['Score', 'Note', '12', 'Cut']);
    expect(svg).toMatch(
      /<title>Score<\/title>[\s\S]*<title>Note<\/title>[\s\S]*<title>12<\/title>[\s\S]*<title>Cut<\/title>/,
    );
  });

  it('inherits INSERT layer only for layer 0 and resolves BYBLOCK per instance', () => {
    const blocks = [
      [0, 'SECTION', 2, 'BLOCKS', 0, 'BLOCK', 2, 'Plate', 10, 0, 20, 0],
      [...line('0'), 62, 0],
      line('etch', 3),
      [0, 'ENDBLK', 0, 'ENDSEC'],
    ].flat();
    const insert = (name: string, x: number) => [0, 'INSERT', 8, name, 2, 'Plate', 10, x, 20, 0];
    const { outputLayers } = convert(
      [...insert('parts', 0), 62, 3, ...insert('Repeat', 10), 420, 0x012345],
      [...table, ...blocks],
    );

    expect(outputLayers.Parts.rgbCode).toBe('#00FF00');
    expect(outputLayers.Repeat.rgbCode).toBe('#012345');
    expect(outputLayers.Etch.paths).toHaveLength(2);
    expect(outputLayers.Etch.rgbCode).toBe('#123456');
  });
});

describe('DXF coordinate frames and curves', () => {
  it('reflects planar polyline points and keeps the ellipse major axis in world coordinates', () => {
    const polyline = [0, 'LWPOLYLINE', 8, 'Line', 90, 2, 10, 30, 20, 0, 10, 40, 20, 20, ...reversed];
    const arc = [0, 'ELLIPSE', 8, 'Arc', 10, 35, 20, 46, 11, 12, 21, 0, 40, 0.5, 41, 0, 42, Math.PI / 2, ...reversed];
    const { geometry, outputLayers } = convert([...polyline, ...arc]);

    expect(geometry).toEqual({ height: 46, width: 87 });
    expect(outputLayers.Line.paths[0]).toContain('M10,46 L0,26');
    expect(outputLayers.Arc.paths[0]).toContain('M87,0 C');
    expect(outputLayers.Arc.paths[0]).toContain('75,6 ');
  });

  const spline = (weights: number[], points: number[][]) => {
    const degree = points.length - 1;
    const knots = points.flatMap(() => [40, 0]).concat(points.flatMap(() => [40, 1e-12]));

    const header = [0, 'SPLINE', 8, 'Curve', 70, 12, 71, degree];
    const controls = points.flatMap(([x, y]) => [10, x, 20, y]);

    return [...header, ...knots, ...weights.flatMap((w) => [41, w]), ...controls];
  };

  it('evaluates rational quadratic splines on small knot intervals', () => {
    const points = [
      [0, 0],
      [10, 30],
      [20, 0],
    ];
    const curve = convert(spline([1, 2, 1], points));

    expect(curve.geometry.height).toBeCloseTo(20);
    expect(curve.outputLayers.Curve.paths[0]).toContain('L10,0 ');
    expect(convert(spline([], points)).geometry.height).toBeCloseTo(15);
  });

  it('uses exact cubic commands only when the weights cancel', () => {
    const points = [
      [0, 0],
      [0, 30],
      [20, 30],
      [20, 0],
    ];
    const rational = convert(spline([1, 2, 2, 1], points));
    const ordinary = convert(spline([2, 2, 2, 2], points));

    expect(rational.geometry.height).toBeCloseTo(180 / 7);
    expect(rational.outputLayers.Curve.paths[0]).toContain('L10,0 ');
    expect(ordinary.outputLayers.Curve.paths[0]).toContain(' C');
  });

  it('reports unsupported fit-only and incomplete rational splines without losing lines', () => {
    const fitOnly = [0, 'SPLINE', 71, 3, 74, 2, 11, 20, 21, 0, 11, 25, 21, 15];
    const incomplete = spline(
      [1, 2],
      [
        [0, 0],
        [1, 1],
        [2, 0],
      ],
    );
    const { outputLayers, skippedCounts } = convert([...line('Valid'), ...fitOnly, ...incomplete]);

    expect(skippedCounts.SPLINE).toBe(2);
    expect(outputLayers.Valid.paths).toHaveLength(1);
  });

  it('retains every vertex of a linear spline with short nonuniform spans', () => {
    const knots = [0, 0, 0.0005, 0.001, 0.0015, 1, 1].flatMap((k) => [40, k]);
    const points = [0, 0, 80, 0, 0].flatMap((y, i) => [10, i * 10, 20, y]);
    const { geometry, outputLayers } = convert([0, 'SPLINE', 8, 'Peak', 71, 1, ...knots, ...points]);

    expect(geometry).toEqual({ height: 80, width: 40 });
    expect(outputLayers.Peak.paths[0]).toContain('M0,80 L10,80 L20,0 L30,80 L40,80 ');
  });

  it('omits move-only paths from the geometry, layer list and combined text bounds', () => {
    const zero = [0, 'LINE', 8, 'Zero', 10, 140, 20, 120, 11, 140, 21, 120];
    const { bbox, geometry, outputLayers } = convert([...line('Visible'), ...zero]);

    expect(geometry).toEqual({ height: 1, width: 1 });
    expect(bbox.width).toBe(1);
    expect(bbox.height).toBe(1);
    expect(Object.keys(outputLayers)).toEqual(['Visible']);
  });

  it('keeps the same physical gap after conversion from kilometers or millimeters', () => {
    const lines = (unit: number) =>
      [
        [0, 'LINE', 8, 'Cut', 10, 0, 20, 0, 11, 100 / unit, 21, 0],
        [0, 'LINE', 8, 'Cut', 10, 100.075 / unit, 20, 0, 11, 100 / unit, 21, 50 / unit],
      ].flat();
    const mm = convert(lines(1), [], 10);
    const km = convert(lines(1e6), [], 1e7);

    expect(km.outputLayers.Cut.paths).toHaveLength(2);
    expect(km.outputLayers.Cut.paths).toEqual(mm.outputLayers.Cut.paths);
    expect(km.geometry.width).toBeCloseTo(1000.75);
  });

  it('joins both ends of adjacent segments while preserving command order', () => {
    const segment = (x: number) => [0, 'LINE', 8, 'Segments', 10, x, 20, 0, 11, x + 1, 21, 0];
    const { outputLayers } = convert([1, 2, 0, 3, 5].flatMap(segment));

    expect(outputLayers.Segments.paths).toHaveLength(2);
    expect(outputLayers.Segments.paths[0]).toContain('M0,0 L1,0 L2,0 L3,0 L4,0 ');
  });
});

describe('DXF shallow arcs and text', () => {
  it.each([0.01, -0.01])('keeps the midpoint between angular samples for bulge %s', (bulge) => {
    const { outputLayers } = convert([
      0,
      'LWPOLYLINE',
      8,
      'Arc',
      90,
      2,
      70,
      0,
      10,
      0,
      20,
      0,
      42,
      bulge,
      10,
      180,
      20,
      8,
    ]);

    expect(outputLayers.Arc.paths[0]).toContain(`L${90 + 4 * bulge},${4 + 90 * bulge} L180,0`);
  });

  it('decodes percent escapes once and skips only closed fields', () => {
    const text = (value: string) => [0, 'TEXT', 8, 'Label', 10, 10, 20, 12, 30, 0, 40, 4, 1, value];
    const result = convert([...text('50%%% %%065 %%p 50%<60%'), ...text('%<field>%')]);

    expect(result.outputLayers.Label.paths[0]).toContain('50% A ± 50%&lt;60%');
    expect(result.skippedCounts).toEqual({ TEXT: 1 });
  });
});

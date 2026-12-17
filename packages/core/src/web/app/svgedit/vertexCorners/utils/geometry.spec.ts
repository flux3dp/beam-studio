import { SVGPathData as SVG } from 'svg-pathdata';

import {
  type CornerModel,
  editSource,
  limitedRadii,
  nodeEditPath,
  renderCorners,
  transformSource,
  vertexList,
} from './geometry';

const square = 'M0 0 H100 V100 H0 Z';
const decorate = (source: string, size: number, style: 'chamfer' | 'round' = 'round'): CornerModel => ({
  corners: Object.fromEntries(
    vertexList(source).flatMap(({ eligible }, i) => (eligible && size > 0 ? [[i, { size, style }]] : [])),
  ),
  source,
  version: 1,
});
const arcs = (d: string) => SVG.parse(d).filter((c) => c.type === SVG.ARC);

describe('editable vertex geometry', () => {
  it('makes four tangent circular arcs with the specified radius', () => {
    const d = renderCorners(decorate(square, 10));

    expect(SVG.parse(d).slice(0, 3)).toMatchObject([
      { type: SVG.MOVE_TO, x: 10, y: 0 },
      { type: SVG.LINE_TO, x: 90, y: 0 },
      { lArcFlag: 0, rX: 10, rY: 10, sweepFlag: 1, type: SVG.ARC, x: 100, y: 10 },
    ]);
    expect(arcs(d)).toHaveLength(4);
    expect(SVG.parse(d).at(-1)?.type).toBe(SVG.CLOSE_PATH);
  });

  it('uses an edge distance for bevels and an angle-dependent trim for fillets', () => {
    const source = 'M0 0 L50 0 L100 50';
    const [, entry, bevel] = SVG.parse(renderCorners(decorate(source, 10, 'chamfer')));

    expect(entry).toMatchObject({ x: 40, y: 0 });
    expect(bevel).toMatchObject({ type: SVG.LINE_TO });
    expect('x' in bevel && bevel.x).toBeCloseTo(50 + Math.sqrt(50));

    const [, filletEntry] = SVG.parse(renderCorners(decorate(source, 10)));

    expect('x' in filletEntry && filletEntry.x).toBeCloseTo(50 - 10 * Math.tan(Math.PI / 8));
  });

  it('reverses the sweep at a re-entrant corner and for reversed winding', () => {
    expect(arcs(renderCorners(decorate('M0 0H100V40H40V100H0Z', 4))).map((c) => c.sweepFlag)).toEqual([
      1, 1, 0, 1, 1, 1,
    ]);
    expect(arcs(renderCorners(decorate('M0 0V100H100V0Z', 4))).every((c) => c.sweepFlag === 0)).toBe(true);
  });

  it('allocates a short shared edge proportionally and leaves remote corners alone', () => {
    const model = decorate('M0 0H100V3H200V100', 8);

    model.corners[2].size = 4;

    const d = SVG.parse(renderCorners(model));

    expect(d[2]).toMatchObject({ rX: 2, x: 100, y: 2 });
    expect(d[3]).toMatchObject({ type: SVG.LINE_TO, x: 100, y: 2 });
    expect(d[4]).toMatchObject({ rX: 1, x: 101, y: 3 });
    expect(d[6]).toMatchObject({ rX: 8 });
    expect(model.corners[1].size).toBe(8);
  });

  it('keeps the exact sharp string at zero and regenerates every size from the same source', () => {
    const source = 'm1.23456789,2.3456789 60,0 0,45 -60,0z';
    const model = decorate(source, 2);
    const first = renderCorners(model);

    model.corners[1].size = 9;
    expect(renderCorners(model)).not.toBe(first);
    model.corners[1].size = 2;
    expect(renderCorners(model)).toBe(first);
    model.corners = {};
    expect(renderCorners(model)).toBe(source);
    expect(renderCorners(decorate(source, 0))).toBe(source);
  });

  it('indexes compound contours independently including an explicit closing edge', () => {
    const source = square + ' m200 0h30v30h-30v-30z';
    const model = decorate(source, 2);

    expect(vertexList(source)).toHaveLength(8);
    expect(arcs(renderCorners(model))).toHaveLength(8);
    model.corners = { 4: { size: 3, style: 'round' } };
    expect(arcs(renderCorners(model))).toMatchObject([{ rX: 3, x: 203, y: 0 }]);
    expect(vertexList(nodeEditPath(source))).toEqual(vertexList(source));
  });

  it('preserves open endpoints and skips both ends of a curve, including a closing curve', () => {
    const source = 'M0 0H20Q30 0 30 10V30H0';

    expect(vertexList(source).map((p) => p.eligible)).toEqual([false, false, false, true, false]);

    const d = SVG.parse(renderCorners(decorate(source, 4)));

    expect(d[0]).toMatchObject({ type: SVG.MOVE_TO, x: 0, y: 0 });
    expect(d[2]).toMatchObject({ type: SVG.QUAD_TO, x: 30, x1: 30, y: 10, y1: 0 });
    expect(d.at(-1)).toMatchObject({ type: SVG.LINE_TO, x: 0, y: 30 });
    expect(vertexList('M0 0H10V10Q0 10 0 0Z').map((p) => p.eligible)).toEqual([false, true, false]);
  });

  it('skips duplicate vertices, straight joins and reversals', () => {
    expect(vertexList('M0 0H2H5H2H2V8').every((p) => !p.eligible)).toBe(true);
  });

  it('retains settings on moved vertices and remaps after inserting or deleting points', () => {
    const model: CornerModel = { corners: { 2: { size: 3, style: 'round' } }, source: square, version: 1 };
    const moved = editSource(model, 'M0 0H100L110 90H0Z', false);

    expect(vertexList(moved.source)[2]).toMatchObject({ x: 110, y: 90 });
    expect(moved.corners).toEqual(model.corners);

    const inserted = editSource(moved, 'M0 0H50H100L110 90H0Z', true);

    expect(inserted.corners).toEqual({ 3: model.corners[2] });
    expect(editSource(inserted, 'M0 0H50H100L0 90Z', true).corners).toEqual({});
  });

  it('transforms the source with an affine matrix and keeps arcs circular on nonuniform resize', () => {
    const model = decorate(square, 3);

    model.source = transformSource(model.source, { a: 0, b: 2, c: -3, d: 0, e: 5, f: 7 });
    expect(vertexList(model.source)[2]).toMatchObject({ x: -295, y: 207 });
    expect(arcs(renderCorners(model)).every((c) => c.rX === 3 && c.rY === 3)).toBe(true);
  });
});

it('reports only constrained selected fillets using the rendered radii across subpaths', () => {
  const model = decorate('M0 0H200V60H0ZM300 0H500V40H300Z', 40);

  model.corners[3].style = 'chamfer';

  const radii = arcs(renderCorners(model)).map((arc) => arc.rX);

  expect(radii).toEqual([30, 30, 30, 20, 20, 20, 20]);
  expect(limitedRadii(model, [0, 3, 4])).toEqual({ count: 2, max: 30, min: 20 });
  expect(limitedRadii(model, [3])).toBeNull();
  delete model.corners[3];
  expect(limitedRadii(model, [0])).toBeNull();
});

it('keeps an explicit curved return when a closed SVG contour has a redundant close command', () => {
  const source = 'M0 0H100V100Q0 80 0 0Z';

  expect(nodeEditPath(source + 'Z')).toBe(nodeEditPath(source));
  expect(renderCorners(decorate(source + 'Z', 5))).toBe(renderCorners(decorate(source, 5)));
});

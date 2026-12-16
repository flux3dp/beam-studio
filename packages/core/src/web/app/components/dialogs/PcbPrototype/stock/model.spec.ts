import { computeGeometry, containsPoint, subtract } from '../geometry';
import { parseBoard } from '../reader';
import sensor from '../sensor.json';
import type { Geometry, Hole, Side } from '../types';

import { csvHeader, parseStockCsv, stockFromBoard } from './import';
import { inspectStock, sensorStock, validStock } from './model';

const board = parseBoard(sensor);
const settings = { expansion: 0, gap: 0.35, mode: 'clear' as const, zones: [] };
const holes = board.layers.flatMap((l) => l.holes);
const faces = {
  bottom: computeGeometry(board.layers, 'bottom', settings),
  top: computeGeometry(board.layers, 'top', settings),
};

describe('pre-plated stock', () => {
  test('matches the example without changing source coordinates or scheduling NPTH as existing', () => {
    const result = inspectStock(sensorStock, holes, faces);

    expect(result.issues).toEqual([]);
    expect(result.existing).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(result.unused).toEqual([]);
    expect(result.protect).toHaveLength(8);
    expect(containsPoint(result.protect, { x: 4.699, y: 6 })).toBe(true);
  });

  test('extracts a blank including mechanical holes from the Gerber and drill sources', () => {
    const blank = stockFromBoard(board, 'test', 'R1');
    const result = inspectStock(blank, holes, faces);

    expect(result.issues).toEqual([]);
    expect(result.existing).toHaveLength(10);
    expect(blank.vias[8]).toMatchObject({ diameter: 2, intent: 'NPTH', x: 3, y: 21 });
  });

  test('refuses a different size, wrong diameter, shifted CAD, duplicate and crossing slot', () => {
    const fail = (change: Partial<Hole>) =>
      inspectStock(sensorStock, [{ ...holes[0], ...change }, ...holes.slice(1)], faces);

    expect(inspectStock({ ...sensorStock, width: 37 }, holes, faces).issues.join()).toMatch(/Stock measures/);
    expect(fail({ diameter: 0.81 }).issues.join()).toMatch(/diameter/);
    expect(fail({ x: 4.01 }).issues.join()).toMatch(/overlaps/);
    expect(fail({ end: { x: 6, y: 6 }, x: 2 }).issues.join()).toMatch(/overlaps/);
    expect(inspectStock(sensorStock, [...holes, holes[0]], faces).issues.join()).toMatch(/Duplicate/);
  });

  test('uses outline minima even for negative origins and protects unused via rings on both faces', () => {
    const stock = parseStockCsv(csvHeader + '\nA,R2,12,10,2,4,0.2,1,PTH\nA,R2,12,10,6,4,0.2,1,PTH');
    const shape = [
      [
        { x: -20, y: -10 },
        { x: -8, y: -10 },
        { x: -8, y: 0 },
        { x: -20, y: 0 },
      ],
    ];
    const pad = [
      [
        { x: -19, y: -7 },
        { x: -17, y: -7 },
        { x: -17, y: -5 },
        { x: -19, y: -5 },
      ],
    ];
    const face: Geometry = {
      ...faces.top,
      board: shape,
      bounds: { height: 10, width: 12, x: -20, y: -10 },
      copper: pad,
      keep: pad,
      removal: subtract(shape, pad),
    };
    const design = [{ ...holes[0], diameter: 0.2, x: -18, y: -6 }];
    const unused = { x: -14, y: -6 };
    const match = inspectStock(stock, design, { bottom: face, top: face });

    expect(match.issues).toEqual([]);
    expect(match.unused).toEqual([unused]);
    expect(containsPoint(subtract(face.removal, match.protect), unused)).toBe(false);
    for (const side of ['top', 'bottom'] as Side[]) {
      const changed = { bottom: face, top: face };

      changed[side] = { ...face, keep: shape };

      const risk = inspectStock(stock, design, changed);

      expect(risk.issues.join()).toContain('retained ' + side);
    }
  });

  test('checks radial contact even if the center of the unused hole is clear', () => {
    const via = { diameter: 0.2, intent: 'PTH' as const, pad: 1, x: 6, y: 6.6 };
    const result = inspectStock({ ...sensorStock, vias: [...sensorStock.vias, via] }, holes, faces);

    expect(result.issues.join()).toContain('touches retained top');
  });

  test('validates physical bounds, identity and one revision per import', () => {
    expect(validStock({ ...sensorStock, id: '' })).toBe(false);
    expect(validStock({ ...sensorStock, vias: [null] })).toBe(false);
    expect(validStock({ ...sensorStock, vias: [...sensorStock.vias, sensorStock.vias[0]] })).toBe(false);
    expect(() => parseStockCsv(csvHeader + '\nA,R2,12,10,2,4,0.2,1,PTH\nA,R3,12,10,6,4,0.2,1,PTH')).toThrow(/single/);
    expect(() => parseStockCsv(csvHeader + '\nA,R2,12,10,0,4,0.2,1,PTH')).toThrow(/dimensions/);
    expect(() => parseStockCsv(csvHeader + '\nA,R2,12,10,2,4,1,0.2,PTH')).toThrow(/dimensions/);
  });

  test('keeps ZIP cutouts and blocks missing material even when the outer dimensions match', () => {
    const cutout = parseBoard(
      sensor.map(({ name, text }) => ({
        name,
        text: name.includes('Edge_Cuts')
          ? text.replace('M02*', 'X170000Y110000D02*X190000D01*Y130000D01*X170000D01*Y110000D01*M02*')
          : text,
      })),
    );
    const blank = stockFromBoard(cutout, 'window', 'R1');
    const matching = {
      bottom: computeGeometry(cutout.layers, 'bottom', settings),
      top: computeGeometry(cutout.layers, 'top', settings),
    };

    expect(blank.outline).toHaveLength(2);
    expect(validStock(JSON.parse(JSON.stringify(blank)))).toBe(true);
    expect(inspectStock(blank, holes, faces).issues.join()).toMatch(/missing material/);
    expect(inspectStock(blank, holes, matching).issues).toEqual([]);
    expect(inspectStock(sensorStock, holes, matching).issues).toEqual([]);
  });

  test('requires an explicit valid local shape and rejects notches crossing the design', () => {
    const blank = stockFromBoard(board, 'notched', 'R1');
    const rectangle = [
      [
        { x: 0, y: 0 },
        { x: 36, y: 0 },
        { x: 36, y: 24 },
        { x: 0, y: 24 },
      ],
    ];
    const square = { ...faces.top, board: rectangle };

    expect(inspectStock(blank, holes, { bottom: square, top: square }).issues.join()).toMatch(/missing material/);
    expect(validStock({ ...blank, outline: undefined })).toBe(false);
    expect(validStock({ ...blank, outline: [[null]] })).toBe(false);
    expect(validStock({ ...blank, width: 40 })).toBe(false);

    const [a, b, c, d] = rectangle[0];

    expect(validStock({ ...blank, outline: [[a, c, b, d]] })).toBe(false);
    expect(validStock({ ...blank, outline: [[a, b, c, { x: Number.NaN, y: 1 }]] })).toBe(false);

    const overPad = [
      { x: 3, y: 5 },
      { x: 5, y: 5 },
      { x: 5, y: 7 },
      { x: 3, y: 7 },
    ];

    expect(validStock({ ...blank, outline: [...rectangle, overPad] })).toBe(false);

    const result = inspectStock(blank, holes, faces);

    expect(Math.max(...result.protect[8].map(({ x, y }) => Math.hypot(x - 3, y - 21)))).toBeCloseTo(1, 8);
  });

  test('normalizes a ZIP outline from a different CAD origin without moving the design', () => {
    const shift = ({ x, y }: { x: number; y: number }) => ({ x: x - 50, y: y + 12 });
    const layers = board.layers.map((layer) => ({
      ...layer,
      holes: layer.holes.map((hole) => ({ ...hole, ...shift(hole) })),
      primitives: layer.primitives.map((op) => ({ ...op, polygons: op.polygons.map((path) => path.map(shift)) })),
    }));
    const blank = stockFromBoard({ ...board, layers }, 'translated', 'R1');

    expect(blank.outline).toEqual(stockFromBoard(board, 'original', 'R1').outline);
    expect(inspectStock(blank, holes, faces).issues).toEqual([]);
  });
});

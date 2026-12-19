import { distance, initialView, pick, project, rectangle, zoomAt } from './projection';

const bounds = { height: 24, width: 36, x: -10, y: 6 };
const size = { height: 510, width: 700 };

describe('PCB viewport', () => {
  test.each([undefined, 'x', 'y'] as const)('maps mirrored coordinates back to the original board, flip %s', (axis) => {
    const view = { pan: { x: 32, y: -54 }, zoom: 1.25 };
    const cad = project(bounds, size, view);
    const physical = project(bounds, size, view, axis);
    const original = { x: -6, y: 10 };
    const expected = cad.screen({ x: axis === 'x' ? 22 : -6, y: axis === 'y' ? 26 : 10 });
    const pixel = physical.screen(original);

    expect(distance(expected, pixel)).toBeLessThan(1e-8);
    expect(distance(physical.cad(pixel), original)).toBeLessThan(1e-8);
  });

  it('keeps the cursor over the same CAD coordinate after repeated zoom and pan', () => {
    const view = { pan: { x: 40, y: -10 }, zoom: 1.5 };
    const p = { x: 420, y: 130 };
    const changed = zoomAt(view, 2, { x: p.x - size.width / 2, y: p.y - size.height / 2 });

    expect(distance(project(bounds, size, changed).cad(p), project(bounds, size, view).cad(p))).toBeLessThan(1e-8);
    expect(zoomAt(initialView, 1000, p).zoom).toBe(64);
  });

  it('uses hole centers, projected edge points, and free coordinates', () => {
    const p = { x: 7, y: 1 };
    const holes = [{ diameter: 0.8, intent: 'PTH' as const, tool: 'T01', x: 7, y: 2 }];
    const edges = [rectangle({ x: 0, y: 0 }, { x: 10, y: 5 })];

    expect(pick(p, holes, edges, 1)).toEqual({ feature: 'hole', hole: 0, x: 7, y: 2 });

    const inside = { x: 7, y: 1.7 };

    expect(pick(inside, holes, [], 0.1)).toEqual({ feature: 'free', ...inside });
    expect(pick(inside, holes, [], 0.1, true)).toMatchObject({ feature: 'hole', hole: 0 });
    expect(pick(p, holes, [], 0.1, true)).toEqual({ feature: 'free', ...p });
    expect(pick(p, [], edges, 2)).toEqual({ feature: 'edge', x: 7, y: 0 });
    expect(pick(p, holes, edges, 0.5)).toEqual({ feature: 'free', ...p });
  });
});

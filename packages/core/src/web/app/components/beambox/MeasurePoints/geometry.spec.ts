import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import { collectAnchors, pickPoint, project, readDistance, screenMatrix } from './geometry';

const matrix = { a: 0.5, b: 0, c: 0, d: 0.5, e: 23.5, f: -4 };
const a = { snapped: true, x: 1000, y: 500 };
const b = { snapped: true, x: 1300, y: 900 };

describe('two point geometry', () => {
  test('keeps distance independent of direction, with signed deltas and design units', () => {
    expect(readDistance(a, b, false)).toEqual({ distance: '50.00 mm', x: '+30.00 mm', y: '+40.00 mm' });
    expect(readDistance(b, a, false)).toEqual({ distance: '50.00 mm', x: '-30.00 mm', y: '-40.00 mm' });
    expect(readDistance(a, b, true).distance).toBe('1.9685 in');
    expect(readDistance(a, { ...b, x: 1200, y: 505 }, false)).toEqual({
      distance: '20.01 mm',
      x: '+20.00 mm',
      y: '+0.50 mm',
    });
  });

  test('marks estimates and subprecision lengths, suppressing negative zero', () => {
    expect(readDistance(a, { ...b, snapped: false }, false).distance).toBe('≈ 50.00 mm');
    expect(readDistance(a, { ...a, x: 999.999 }, false)).toEqual({ distance: '< 0.01 mm', x: '0.00 mm', y: '0.00 mm' });
    expect(readDistance(a, { ...a, x: 999.999 }, true).distance).toBe('< 0.0001 in');
  });

  test.each([0.05, 0.5, 1, 2, 20])(
    'uses six screen pixels at scale %s and inverts both axes for free points',
    (scale) => {
      const m = { ...matrix, a: scale, d: scale };
      const cursor = project(m, a);

      expect(pickPoint([a], m, { ...cursor, x: cursor.x + 6 })).toEqual(a);
      expect(pickPoint([a], m, { ...cursor, x: cursor.x + 7 })).toEqual({
        snapped: false,
        x: expect.closeTo(a.x + 7 / scale, 8),
        y: expect.closeTo(a.y, 8),
      });
    },
  );

  test('ties between distinct anchors are ambiguous, duplicates and a closer third anchor are not', () => {
    const cursor = project(matrix, a);
    const left = { ...a, x: a.x - 5 };
    const right = { ...a, x: a.x + 5 };

    expect(pickPoint([left, right], matrix, cursor)).toBe('ambiguous');
    expect(pickPoint([left, left], matrix, cursor)).toEqual(left);
    expect(pickPoint([left, right, a], matrix, cursor)).toEqual(a);
  });

  test('rejects singular, missing and invalid matrices', () => {
    for (const bad of [null, { ...matrix, d: 0 }, { ...matrix, a: Number.NaN }, { ...matrix, f: Infinity }]) {
      expect(screenMatrix({ getScreenCTM: () => bad } as SVGGraphicsElement)).toBeNull();
    }
  });

  test('projects visible direct children and selected shapes, including locked layers and transformed lines', () => {
    useCanvasesStore.setState({
      activeCanvasId: 'c1',
      canvases: [
        { id: 'c0', name: 'First' },
        { id: 'c1', name: 'Second' },
      ],
    });

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    svg.innerHTML = `
      <g class="layer"><rect/></g>
      <g class="layer" data-canvas-id="c1" style="display:none"><line/></g>
      <g class="layer" data-canvas-id="c1" data-lock="true">
        <rect/><rect rx="12"/><rect class="rotated"/><rect style="opacity:0"/>
        <g><rect/></g>
      </g>
      <g data-tempgroup="true"><line class="rotated"/><rect data-imageborder="true"/></g>`;
    for (const shape of svg.querySelectorAll('line,rect')) {
      const local = shape.classList.contains('rotated') ? { ...matrix, a: 0, b: 0.5, c: -0.5, d: 0 } : matrix;
      const values =
        shape.tagName === 'line'
          ? { x1: 20, x2: 60, y1: 0, y2: 10 }
          : { height: 400, rx: Number(shape.getAttribute('rx')), ry: 0, width: 300, x: 10, y: 20 };

      Object.assign(shape, { getScreenCTM: () => local });
      for (const [name, value] of Object.entries(values)) {
        Object.assign(shape, { [name]: { baseVal: { value } } });
      }
    }

    expect(collectAnchors(svg, matrix)).toEqual([
      { x: 10, y: 20 },
      { x: 310, y: 20 },
      { x: 10, y: 420 },
      { x: 310, y: 420 },
      { x: 0, y: 20 },
      { x: -10, y: 60 },
    ]);
  });
});

test('an unpainted rectangle does not offer invisible measurement corners', () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  svg.innerHTML = '<g data-tempgroup="true"><rect fill="none" stroke="none"/></g>';

  const rect = svg.querySelector('rect')!;

  Object.assign(rect, { getScreenCTM: () => matrix });
  for (const [key, value] of Object.entries({ height: 20, rx: 0, ry: 0, width: 10, x: 0, y: 0 })) {
    Object.assign(rect, { [key]: { baseVal: { value } } });
  }

  expect(collectAnchors(svg, matrix)).toEqual([]);
  rect.setAttribute('fill', 'black');
  expect(collectAnchors(svg, matrix)).toHaveLength(4);
});

test('inline dimensions supply the square corners when one radius is explicitly zero', () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  svg.innerHTML = '<g data-tempgroup="true"><rect style="width:50px" rx="0" ry="5" fill="black"/></g>';

  const rect = svg.querySelector('rect')!;

  Object.assign(rect, {
    getBBox: () => ({ height: 30, width: 50, x: 20, y: 10 }),
    getScreenCTM: () => matrix,
    rx: { baseVal: { value: 0 } },
    ry: { baseVal: { value: 5 } },
  });
  expect(collectAnchors(svg, matrix)).toContainEqual({ x: 70, y: 40 });
  rect.removeAttribute('rx');
  expect(collectAnchors(svg, matrix)).toEqual([]);
});

test('half a hundredth on the ruler rounds consistently for both directions', () => {
  const first = { snapped: true, x: 0, y: 0 };
  const second = { ...first, x: 13.35 };

  expect(readDistance(first, second, false)).toMatchObject({ distance: '1.34 mm', x: '+1.34 mm' });
  expect(readDistance(second, first, false).x).toBe('-1.34 mm');
});

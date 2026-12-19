import { SVGPathData } from 'svg-pathdata';

beforeAll(() => {
  require('../../../../../public/js/lib/svgeditor/svgutils.js');
});

const toPath = (attrs: Record<string, string>) => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  Object.assign(rect, { getBBox: () => ({ height: 2200, width: 2200, x: 0, y: 0 }) });
  for (const [name, value] of Object.entries(attrs)) rect.setAttribute(name, value);

  return new SVGPathData(window.svgedit.utilities.getPathDFromElement(rect));
};

test.each(['rx', 'ry'])('inherits %s and preserves a large circular corner at the diagonal', (radius) => {
  const path = toPath({ [radius]: '1000' });
  const corner = path.commands[1];

  if (corner.type !== SVGPathData.CURVE_TO) throw new Error('Expected a cubic corner');

  const x = (3 * corner.x1 + 3 * corner.x2 + corner.x) / 8;
  const y = (1000 + 3 * corner.y1 + 3 * corner.y2 + corner.y) / 8;

  expect(Math.hypot(x - 1000, y - 1000)).toBeCloseTo(1000);
});

test('an explicit zero radius disables rounding', () => {
  expect(toPath({ rx: '1000', ry: '0' }).commands.some(({ type }) => type === SVGPathData.CURVE_TO)).toBe(false);
});

test.each(['500 700 1100 800 600 1100', '500,700 1100,800 600,1100', '500,700\n1100 800\t600,1100'])(
  'keeps coordinate pairs intact in polygons with points %s',
  (points) => {
    const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');

    polygon.setAttribute('points', points);

    const path = new SVGPathData(window.svgedit.utilities.getPathDFromElement(polygon));

    expect(path.commands).toMatchObject([
      { type: SVGPathData.MOVE_TO, x: 500, y: 700 },
      { type: SVGPathData.LINE_TO, x: 1100, y: 800 },
      { type: SVGPathData.LINE_TO, x: 600, y: 1100 },
      { type: SVGPathData.CLOSE_PATH },
    ]);
  },
);

test('writes line coordinates as SVG user units instead of copying physical length strings', () => {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');

  line.setAttribute('x1', '1in');
  line.setAttribute('x2', '2in');
  Object.assign(line, {
    x1: { baseVal: { value: 96 } },
    x2: { baseVal: { value: 192 } },
    y1: { baseVal: { value: 0 } },
    y2: { baseVal: { value: 0 } },
  });
  expect(window.svgedit.utilities.getPathDFromElement(line)).toBe('M96,0L192,0');
});

test('resolves a physical corner radius to SVG drawing units before clamping', () => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  rect.setAttribute('rx', '1in');
  Object.assign(rect, {
    getBBox: () => ({ height: 220, width: 300, x: 10, y: 20 }),
    rx: { baseVal: { value: 96 } },
  });

  const path = new SVGPathData(window.svgedit.utilities.getPathDFromElement(rect));

  expect(path.commands[0]).toMatchObject({ type: SVGPathData.MOVE_TO, x: 10, y: 116 });
  expect(path.commands[1]).toMatchObject({ type: SVGPathData.CURVE_TO, x: 106, y: 20 });
});

test('starts a dashed circle at its rightmost point and draws clockwise', () => {
  const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');

  Object.assign(circle, {
    cx: { baseVal: { value: 50 } },
    cy: { baseVal: { value: 40 } },
    r: { baseVal: { value: 25 } },
  });

  const path = new SVGPathData(window.svgedit.utilities.getPathDFromElement(circle));

  expect(path.commands[0]).toMatchObject({ type: SVGPathData.MOVE_TO, x: 75, y: 40 });
  expect(path.commands[1]).toMatchObject({ type: SVGPathData.CURVE_TO, x: 50, y: 65 });
});

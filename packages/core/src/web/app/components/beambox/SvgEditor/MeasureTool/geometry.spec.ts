import { findHit, formatLength, indexArtwork, measure } from './geometry';

const svg = (source: string) =>
  new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${source}</svg>`, 'image/svg+xml')
    .documentElement as unknown as SVGSVGElement;

// The viewport scales and translates. Each leaf supplies the combined screen
// transform of its own drawing space, including any enclosing group.
const view = (zoom = 1) => {
  const inverse = {
    a: 1 / zoom,
    multiply: ({ a, b, c, d, e, f }: DOMMatrixReadOnly) => ({
      a: a / zoom,
      b: b / zoom,
      c: c / zoom,
      d: d / zoom,
      e: (e - 100) / zoom,
      f: (f - 50) / zoom,
    }),
    transformPoint: ({ x, y }: Pick<DOMPoint, 'x' | 'y'>) => ({ x: (x - 100) / zoom, y: (y - 50) / zoom }),
  } as DOMMatrix;

  return inverse;
};

function fixture(source: string, transformed = false) {
  const root = svg(source);
  const ctm = transformed ? { a: 0, b: 4, c: -2, d: 0, e: 300, f: 70 } : { a: 2, b: 0, c: 0, d: 2, e: 100, f: 50 };

  for (const element of root.querySelectorAll('*')) {
    Object.assign(element, {
      getBoundingClientRect: () => ({ bottom: 1050, height: 1000, left: 100, right: 1100, top: 50, width: 1000 }),
      getScreenCTM: () => ctm,
    });
  }

  const targets = indexArtwork(root, view(2));

  return (x: number, y: number, zoom = 2) => findHit(targets, { x, y }, view(zoom), true);
}

test('distance, signed deltas, clockwise angle, units and a zero-length gesture', () => {
  const a = { x: 50, y: 50 };
  const b = { x: 450, y: 350 };

  expect(measure(a, b, false)).toEqual({ angle: '36.87°', distance: '50.00 mm', dx: '+40.00 mm', dy: '+30.00 mm' });
  expect(measure(b, a, true)).toEqual({ angle: '-143.13°', distance: '1.969 in', dx: '-1.575 in', dy: '-1.181 in' });
  expect(measure(a, a, false)).toEqual({ angle: '—', distance: '0.00 mm', dx: '0.00 mm', dy: '0.00 mm' });
  expect(formatLength(-1e-9, true, true)).toBe('0.000 in');
});

test('two circles, including a locked one, have precise centres and an eight-screen-pixel snap radius', () => {
  const hit = fixture(
    '<circle cx="100" cy="200" r="30"/><ellipse data-lock="true" cx="400" cy="200" rx="30" ry="30"/>',
  );
  const a = hit(103, 201).mark;
  const b = hit(397, 200).mark;

  expect(a.kind).toBe('center');
  expect(b.kind).toBe('center');
  expect(measure(a, b, false).distance).toBe('30.00 mm');
  expect(hit(103, 201, 4).mark.kind).toBe('free');
  expect(hit(131, 201).mark.kind).toBe('node');
});

test('intersections, transformed endpoints, open contour lengths and scaling in both axes', () => {
  const hit = fixture('<g><path d="M0 0H100V50"/><line x1="50" y1="-5" x2="50" y2="50"/></g>', true);

  expect(hit(99, 11).mark).toEqual({ kind: 'node', x: 100, y: 10 });
  expect(hit(51, 210).mark).toEqual({ kind: 'node', x: 50, y: 210 });
  expect(hit(99, 111).mark).toEqual({ kind: 'intersection', x: 100, y: 110 });
  expect(hit(100, 80).contour?.closed).toBe(false);
  expect(hit(100, 80).contour?.length).toBeCloseTo(250);
});

test('a sharp corner remains a node, hover reports only the nearest contour', () => {
  const hit = fixture('<path d="M50 50h400v300h-400Z M130 130h50v50h-50Z"/>');

  expect(hit(51, 51).mark.kind).toBe('node');
  expect(hit(220, 50).contour?.length).toBeCloseTo(1400);
  expect(hit(130, 150).contour?.length).toBeCloseTo(200);
  expect(hit(200, 200).contour).toBeUndefined();
});

test('an arc is measured along its curve, while dragging reads the chord', () => {
  const hit = fixture('<path d="M50 150A100 100 0 0 1 250 150"/>');

  expect(formatLength(hit(150, 50).contour!.length, false)).toBe('31.42 mm');
  expect(measure(hit(50, 150).mark, hit(250, 150).mark, false).distance).toBe('20.00 mm');
});

test('definitions, hidden layers and temporary selection borders never attract the pointer', () => {
  const hit = fixture(`
    <defs><rect width="200" height="100"/></defs>
    <g display="none"><path d="M0 0L10 10"/></g>
    <rect data-imageborder="true" width="100" height="100"/>
  `);

  expect(hit(0, 0)).toEqual({ mark: { kind: 'free', x: 0, y: 0 } });
});

test('neither an invisible group nor a transparent element supplies snap or contour targets', () => {
  const hit = fixture(`
    <g style="opacity:0"><g><path d="M10 10L30 10"/><circle cx="30" cy="10" r="10"/></g></g>
    <rect opacity="0" x="10" y="10" width="50" height="80"/>
    <path d="M20 100L90 100"/>
  `);

  expect(hit(10, 10)).toEqual({ mark: { kind: 'free', x: 10, y: 10 } });
  expect(hit(30, 10)).toEqual({ mark: { kind: 'free', x: 30, y: 10 } });
  expect(hit(20, 100).mark.kind).toBe('node');
});

test('a circular ruler uses the exact circumference only when the transform keeps the shape circular', () => {
  const circle = fixture('<circle cx="625" cy="300" r="625"/>')(0, 300).contour!;
  const stretched = fixture('<circle cx="80" cy="50" r="25"/>', true)(50, 220).contour!;

  expect(formatLength(circle.data.perimeter, false)).toBe('392.70 mm');
  expect(stretched.data.perimeter).toBeUndefined();
  expect(stretched.length).toBeGreaterThan(2 * Math.PI * 25);
});

test('a child can opt back into visibility inside a hidden group', () => {
  const hit = fixture('<g visibility="hidden"><path visibility="visible" d="M10 10H90"/></g>');

  expect(hit(50, 10).contour?.length).toBeCloseTo(80);
});

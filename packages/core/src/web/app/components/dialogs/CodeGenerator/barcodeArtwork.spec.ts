import { measureArtwork, renderBarcode } from './barcodeArtwork';

const createSvg = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');

test.each([
  ['EAN8', '12345670', 67],
  ['EAN13', '5901234123457', 95],
  ['UPC', '123456789012', 95],
  ['UPCE', '123456', 51],
] as const)('keeps fractional module spacing between %s groups', (format, value, modules) => {
  const svg = createSvg();
  const options = { displayValue: false, format, width: 1.3 };
  const { width } = renderBarcode(svg, value, options);
  const lastGroup = svg.querySelectorAll('g')[svg.querySelectorAll('g').length - 1];
  const origin = Number(lastGroup.getAttribute('transform')!.split(',')[0].slice('translate('.length));
  const last = lastGroup.lastElementChild!;
  const end = origin + Number(last.getAttribute('x')) + Number(last.getAttribute('width'));

  expect(end - 10).toBeCloseTo(modules * options.width);
  expect(width).toBeCloseTo(20 + modules * options.width);
  expect(Number(svg.firstElementChild!.getAttribute('width'))).toBeCloseTo(width);
});

test('hidden EAN caption settings cannot change guard heights', () => {
  const svg = createSvg();
  const options = { displayValue: false, format: 'EAN8', height: 30, width: 2 };
  const heights = () => new Set(Array.from(svg.querySelectorAll('g rect'), (bar) => bar.getAttribute('height')));

  renderBarcode(svg, '12345670', options);
  expect(heights()).toEqual(new Set(['42', '30']));
  renderBarcode(svg, '12345670', { ...options, fontSize: 8, textMargin: 60 });
  expect(heights()).toEqual(new Set(['42', '30']));
});

test('keeps repeated spaces in captions through SVG serialization', () => {
  const svg = createSvg();

  renderBarcode(svg, 'X  X', { displayValue: true, format: 'CODE128' });

  const caption = svg.querySelector('text')!;

  expect(caption.textContent).toBe('X  X');
  expect(new XMLSerializer().serializeToString(caption)).toContain('xml:space="preserve"');
});

test.each([false, true])('fits descenders in the SVG with one layout read, inverted = %s', (inverted) => {
  const svg = createSvg();
  const viewport = renderBarcode(svg, 'gggggg', { displayValue: true, fontSize: 92, format: 'CODE128', height: 30 });

  svg.getBBox = jest.fn(() => ({ height: 145, width: 234, x: 10, y: 10 }) as DOMRect);

  const size = measureArtwork(svg, viewport, inverted, true);

  expect(svg.getBBox).toHaveBeenCalledTimes(1);
  expect(size.height).toBe(inverted ? 155 : 145);
  expect(svg).toHaveAttribute('height', '155px');
  expect(svg).toHaveAttribute('viewBox', `0 0 ${viewport.width} 155`);
  expect(svg.firstElementChild).toHaveAttribute('height', '155');
});

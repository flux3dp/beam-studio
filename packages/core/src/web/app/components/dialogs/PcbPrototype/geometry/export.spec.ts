import { renderSvg } from './export';

const bounds = { height: 20, width: 30.5, x: -5, y: 2 };
const ring = [
  [
    { x: -4, y: 20 },
    { x: 5, y: 20 },
    { x: 0, y: 3 },
  ],
  [
    { x: -2, y: 18 },
    { x: 2, y: 18 },
    { x: 0, y: 14 },
  ],
];

describe('PCB SVG export', () => {
  it('bakes in the origin and Y inversion, preserving the physical frame and holes without any marks', () => {
    const svg = renderSvg(ring, bounds, 'A & B <top>');
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const root = doc.documentElement;
    const path = doc.querySelector('path')!;

    expect(root.getAttribute('width')).toBe('30.5mm');
    expect(root.getAttribute('height')).toBe('20mm');
    expect(root.getAttribute('viewBox')).toBe('0 0 30.5 20');
    expect(doc.querySelector('title')?.textContent).toBe('A & B <top>');
    expect(Array.from(root.children, (node) => node.localName)).toEqual(['title', 'path']);
    expect(path.getAttribute('d')).toBe('M1,2L10,2L5,19ZM3,4L7,4L5,8Z');
    expect(path.getAttribute('fill-rule')).toBe('evenodd');
    expect(path.getAttribute('stroke')).toBe('none');
    expect(doc.querySelector('[transform]')).toBeNull();
  });

  it('trims decimals to the nanometre grid and escapes untrusted labels', () => {
    const svg = renderSvg(
      [[{ x: -4.9999991, y: 21.9999999 }, ...ring[0]]],
      bounds,
      '</title>\u0000<script>"x"</script>',
    );

    expect(svg).toContain('M0.000001,0L1,2');
    expect(svg).toContain('&lt;/title&gt;&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
    expect(svg).not.toContain('<script>');
  });

  it('rejects invalid frame dimensions and coordinates', () => {
    expect(() => renderSvg(ring, { ...bounds, height: 0 }, '')).toThrow();
    expect(() => renderSvg(ring, { ...bounds, width: Infinity }, '')).toThrow();
    expect(() => renderSvg(ring, { ...bounds, x: Number.NaN }, '')).toThrow();
    expect(() => renderSvg([[...ring[0], { x: Number.NaN, y: 1 }]], bounds, '')).toThrow();
  });
});

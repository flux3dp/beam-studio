import { normalizeStaticStyles } from './staticStyles';

const prepare = (body: string) => {
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`, 'image/svg+xml');

  normalizeStaticStyles(doc);

  return doc;
};

it('selects one static branch, respecting extensions and preserving the transform', () => {
  const doc = prepare(
    '<switch transform="scale(2)"><title>label</title><g requiredExtensions="test"/><rect/><line/></switch>',
  );

  expect(doc.querySelector('g[transform="scale(2)"] > rect')).not.toBeNull();
  expect(doc.querySelector('line, switch, [requiredExtensions]')).toBeNull();
});

it('uses inherited gradient stops, fallback colors and relative geometry', () => {
  const doc = prepare(
    '<linearGradient id="ink" stop-color="red"><stop stop-color="inherit"/></linearGradient>' +
      '<g font-size="12px"><rect width="3em" fill="url(#ink) red" stroke="url(#bad) blue"/></g>',
  );

  expect(doc.querySelector('stop')?.getAttribute('stop-color')).toBe('red');
  expect(doc.querySelector('rect')?.getAttribute('fill')).toBe('url(#ink)');
  expect(doc.querySelector('rect')?.getAttribute('stroke')).toBe('blue');
  expect(doc.querySelector('rect')?.getAttribute('width')).toBe('36');
});

it('normalizes numeric offsets on a reused guide, preserving percent and dash calibration', () => {
  const body =
    '<path id="guide" pathLength="200" d="M0 10H100"/><use href="#guide"/><text><textPath href="#guide" startOffset="50">Hi</textPath><textPath href="#guide" startOffset="70%">there</textPath></text>';
  const doc = prepare(body);

  expect(doc.querySelector('path')?.hasAttribute('pathLength')).toBe(false);
  expect(doc.querySelector('use')?.hasAttribute('startOffset')).toBe(false);
  expect(Array.from(doc.querySelectorAll('textPath'), (n) => n.getAttribute('startOffset'))).toEqual(['25%', '70%']);
  expect(
    prepare('<g stroke-dasharray="2 3">' + body + '</g>')
      .querySelector('path')
      ?.hasAttribute('pathLength'),
  ).toBe(true);
});

it('uses the declared fallback for an empty tile and preserves usable patterns', () => {
  const doc = prepare(
    '<pattern id="empty" width="0" height="10"/><pattern id="tile" width="2" height="2"/>' +
      '<rect fill="url(#empty) lime" stroke="url(#tile) black"/>',
  );

  expect(doc.querySelector('rect')?.getAttribute('fill')).toBe('lime');
  expect(doc.querySelector('rect')?.getAttribute('stroke')).toBe('url(#tile)');
});

it('removes paints using empty gradients and keeps inherited stops', () => {
  const doc = prepare(
    '<linearGradient id="empty"/><radialGradient id="alias" href="#empty"/>' +
      '<linearGradient id="ink"><stop offset="0"/></linearGradient><linearGradient id="copy" href="#ink"/>' +
      '<rect fill="url(#alias) red" stroke="url(#copy)"/><circle fill="url(#empty)"/>',
  );

  expect(doc.querySelector('rect')?.getAttribute('fill')).toBe('none');
  expect(doc.querySelector('rect')?.getAttribute('stroke')).toBe('url(#copy)');
  expect(doc.querySelector('circle')?.getAttribute('fill')).toBe('none');
});

import { outlinePresentation } from './font-outline';

const text = () => document.createElementNS('http://www.w3.org/2000/svg', 'text');

test.each(['style', 'transform-origin'])(
  'captures the rendered text frame for %s without composing it twice',
  (key) => {
    const label = text();
    const parent = document.createElementNS(label.namespaceURI, 'g');
    const transform = 'rotate(30)';
    const matrix = { a: 1.5, b: 0, c: 0, d: 1.5, e: 20, f: 30 };

    parent.append(label);
    label.setAttribute(key, key === 'style' ? 'transform:scale(1.5)' : '400 500');
    label.setAttribute('transform', transform);
    Object.defineProperty(label, 'getScreenCTM', { value: () => matrix });
    Object.defineProperty(parent, 'getScreenCTM', { value: () => ({ inverse: () => ({ multiply: () => matrix }) }) });

    expect(outlinePresentation(label, transform, false)).toEqual({
      attributes: { transform: 'matrix(1.5 0 0 1.5 20 30)' },
      keepFrame: true,
    });
    expect(label.getAttribute('transform')).toBe(transform);
    expect(outlinePresentation(label, 'translate(50)', true)).toEqual({
      attributes: { transform: 'translate(50)' },
      keepFrame: false,
    });
  },
);

test('keeps explicit text opacity and local effects without copying handlers or external sources', () => {
  const label = text();

  label.setAttribute('visibility', 'hidden');
  label.setAttribute('opacity', '0.3');
  label.setAttribute('mask', 'url("#soft")');
  label.setAttribute('clip-path', 'url(#window)');
  label.setAttribute('filter', 'url(#offset)');
  label.setAttribute('onclick', 'unexpected()');
  expect(outlinePresentation(label, null, false)).toEqual({
    attributes: {
      'clip-path': 'url(#window)',
      filter: 'url(#offset)',
      mask: 'url("#soft")',
      opacity: '0.3',
      visibility: 'hidden',
    },
    keepFrame: true,
  });

  label.setAttribute('mask', 'url(https://example.invalid/file.svg#other)');
  label.setAttribute('style', 'opacity:0.5');

  const { attributes } = outlinePresentation(label, null, false);

  expect(attributes.mask).toBeUndefined();
  expect(attributes.opacity).toBe('0.5');
});

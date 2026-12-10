import { parseFragment, serializeFragment, toFragmentElement, utf8Length } from './fragment';

const SVG = 'http://www.w3.org/2000/svg';

const svg = (markup: string): Element => {
  const container = document.createElementNS(SVG, 'svg');

  container.innerHTML = markup;

  return container.firstElementChild!;
};

const build = (markup: string) => toFragmentElement(svg(markup));

describe('saved artwork fragment', () => {
  test('keeps geometry, transforms, fill rules and outlines; leaves ids and editor data behind', () => {
    const result = build(
      `<g id="svg_3" data-ratiofixed="true" class="x" transform="rotate(30 50 50)">
        <title>seal</title>
        <path id="svg_4" data-np="0" d="M0 0H100V100H0Z M20 20V80H80V20Z" fill-rule="evenodd" fill="#333333" fill-opacity="1"
          stroke="#333333" vector-effect="non-scaling-stroke" transform="matrix(1 0 0 1 10 0)" style="pointer-events:inherit"/>
        <line x1="0" y1="0" x2="350" y2="0" stroke="#000"/>
      </g>`,
    );

    expect('element' in result).toBe(true);

    const markup = serializeFragment((result as { element: Element }).element);

    expect(markup).toBe(
      '<g xmlns="http://www.w3.org/2000/svg" transform="rotate(30 50 50)">' +
        '<path d="M0 0H100V100H0Z M20 20V80H80V20Z" fill-rule="evenodd" fill="#333333" fill-opacity="1" stroke="#333333" vector-effect="non-scaling-stroke" transform="matrix(1 0 0 1 10 0)"/>' +
        '<line x1="0" y1="0" x2="350" y2="0" stroke="#000"/>' +
        '</g>',
    );
  });

  test.each([
    ['text', '<text x="0" y="10">Shop</text>', 'text'],
    ['a group holding text', '<g><path d="M0 0L1 1"/><text>Shop</text></g>', 'text'],
    ['text on a path', '<g data-textpath-g="1"><path d="M0 0L1 1"/></g>', 'text'],
    ['an image', '<image href="data:image/png;base64,AAAA" width="10" height="10"/>', 'unsupported'],
    ['a use of an imported file', '<use href="#svg_9"/>', 'unsupported'],
    ['a gradient fill', '<rect width="10" height="10" fill="url(#gradient)"/>', 'unsupported'],
    ['a filter', '<path d="M0 0L1 1" filter="url(#blur)"/>', 'unsupported'],
    ['a clip path', '<path d="M0 0L1 1" clip-path="url(#clip)"/>', 'unsupported'],
    ['a mask', '<path d="M0 0L1 1" mask="url(#m)"/>', 'unsupported'],
    ['an event handler', '<path d="M0 0L1 1" onclick="alert(1)"/>', 'unsupported'],
    ['a style reference', '<path d="M0 0L1 1" style="fill:url(#g)"/>', 'unsupported'],
    ['hidden content', '<path d="M0 0L1 1" display="none"/>', 'unsupported'],
    ['a pass-through object', '<g data-pass-through="1"><path d="M0 0L1 1"/></g>', 'unsupported'],
    ['a non-finite size', '<rect width="Infinity" height="10"/>', 'unsupported'],
    ['a malformed transform', '<path d="M0 0L1 1" transform="translate(NaN)"/>', 'unsupported'],
  ])('refuses %s as a whole', (_, markup, issue) => {
    expect(build(markup)).toEqual({ issue });
  });

  test('reads back exactly what capture writes, as a detached element of this document', () => {
    const { element } = build('<g><circle cx="5" cy="5" r="5"/><polygon points="0,0 10,0 5,8"/></g>') as {
      element: Element;
    };
    const parsed = parseFragment(serializeFragment(element))!;

    expect(parsed.namespaceURI).toBe(SVG);
    expect(parsed.ownerDocument).toBe(document);
    expect(parsed.isConnected).toBe(false);
    expect(parsed.tagName).toBe('g');
    expect(Array.from(parsed.children, (child) => child.tagName)).toEqual(['circle', 'polygon']);
  });

  test.each([
    ['a script', `<script xmlns="${SVG}">alert(1)</script>`],
    ['an external reference', `<image xmlns="${SVG}" href="https://example.com/a.png"/>`],
    ['an unknown attribute', `<path xmlns="${SVG}" d="M0 0L1 1" onload="alert(1)"/>`],
    ['an id', `<path xmlns="${SVG}" id="svg_1" d="M0 0L1 1"/>`],
    ['a data attribute', `<path xmlns="${SVG}" data-np="1" d="M0 0L1 1"/>`],
    ['two roots', `<path xmlns="${SVG}" d="M0 0L1 1"/><path xmlns="${SVG}" d="M0 0L1 1"/>`],
    ['stray text', `<g xmlns="${SVG}">hello<path d="M0 0L1 1"/></g>`],
    ['broken markup', `<path xmlns="${SVG}" d="M0 0L1 1"`],
    ['a child of a shape', `<path xmlns="${SVG}" d="M0 0L1 1"><path d="M0 0L1 1"/></path>`],
    ['non-finite geometry', `<rect xmlns="${SVG}" width="1e999" height="1"/>`],
  ])('rejects a stored fragment with %s', (_, markup) => {
    expect(parseFragment(markup)).toBeNull();
  });

  test('measures the encoded size', () => {
    expect(utf8Length('abc')).toBe(3);
    expect(utf8Length('印章')).toBe(6);
    expect(utf8Length('😀')).toBe(4);
  });
});

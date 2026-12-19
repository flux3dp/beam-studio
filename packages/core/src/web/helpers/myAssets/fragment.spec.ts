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

  test('stores approved inline geometry, fill and dash properties as plain attributes', () => {
    const result = build(
      '<g><rect width="300" height="200" style="width:170px;stroke-dasharray:15px 10px;stroke-dashoffset:6px;pointer-events:none"/>' +
        '<path d="M0 0H10V10Z" fill-rule="nonzero" style="fill-rule:evenodd"/></g>',
    );

    if ('issue' in result) throw new Error(result.issue);

    const saved = parseFragment(serializeFragment(result.element))!;
    const rect = saved.querySelector('rect')!;

    expect(saved.querySelector('[style]')).toBeNull();
    expect(rect.getAttribute('width')).toBe('170');
    expect(rect.getAttribute('stroke-dasharray')?.split(/[,\s]+/)).toEqual(['15', '10']);
    expect(rect.getAttribute('stroke-dashoffset')).toBe('6');
    expect(saved.querySelector('path')!.getAttribute('fill-rule')).toBe('evenodd');
  });

  test('keeps a visible rectangle while dropping overflow and a label resembling a URL', () => {
    const result = build('<rect width="8" height="9" data-object-name="URL(badge)" style="overflow:hidden"/>');

    if ('issue' in result) throw new Error(result.issue);

    expect(result.element.getAttributeNames()).toEqual(['width', 'height']);
  });

  test('captures the rendered local transform including its CSS origin', () => {
    const source = svg(
      '<rect width="30" height="20" transform="translate(5)" style="transform: rotate(90deg);transform-origin: 15px 10px"/>',
    );
    const screen = { a: 0, b: 2, c: -2, d: 0, e: 250, f: 90 };
    const multiply = jest.fn(() => ({ a: 0, b: 1, c: -1, d: 0, e: 25, f: -5 }));

    Object.defineProperty(source.parentElement, 'getScreenCTM', { value: () => ({ inverse: () => ({ multiply }) }) });
    Object.defineProperty(source, 'getScreenCTM', { value: () => screen });

    const result = toFragmentElement(source);

    expect(multiply).toHaveBeenCalledWith(screen);

    if ('issue' in result) throw new Error(result.issue);

    expect(result.element.getAttribute('transform')).toBe('matrix(0 1 -1 0 25 -5)');
  });

  test.each([
    ['collapsed descendant', '<g><circle r="2"/><circle r="3" visibility="collapse"/></g>', 'unsupported'],
    ['collapsed style', '<circle r="2" style="visibility:collapse"/>', 'unsupported'],
    ['unsupported relative geometry', '<rect width="10" style="width:50%"/>', 'unsupported'],
    ['text', '<text x="0" y="10">Shop</text>', 'text'],
    ['a group holding text', '<g><path d="M0 0L1 1"/><text>Shop</text></g>', 'text'],
    ['text on a path', '<g data-textpath-g="1"><path d="M0 0L1 1"/></g>', 'text'],
    ['an image', '<image href="data:image/png;base64,AAAA" width="10" height="10"/>', 'unsupported'],
    ['a use of an imported file', '<use href="#svg_9"/>', 'unsupported'],
    ['a gradient fill', '<rect width="10" height="10" fill="url(#gradient)"/>', 'unsupported'],
    ['a filter', '<path d="M0 0L1 1" filter="url(#blur)"/>', 'unsupported'],
    ['inset clip', '<rect width="20" height="10" style="clip-path:inset(20% 10%) fill-box"/>', 'unsupported'],
    ['filter on nested object', '<g><circle r="2" style="filter:blur(2px)"/></g>', 'unsupported'],
    ['a clip path', '<path d="M0 0L1 1" clip-path="url(#clip)"/>', 'unsupported'],
    ['a gradient mask', '<rect width="10" style="mask-image:linear-gradient(black,transparent)"/>', 'unsupported'],
    ['hidden by inline display', '<rect width="10" style="display:none"/>', 'unsupported'],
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

test('saves true gaps in calibrated artwork, including the starting offset', () => {
  const path = svg('<path d="M0 0H1000" pathLength="10" stroke-dasharray="1 1" stroke-dashoffset="0.5"/>');

  Object.assign(path, { getTotalLength: () => 1000 });

  const result = toFragmentElement(path);

  if ('issue' in result) throw new Error(result.issue);

  expect(result.element.getAttribute('stroke-dasharray')).toBe('100 100');
  expect(result.element.getAttribute('stroke-dashoffset')).toBe('50');
  expect(result.element.hasAttribute('pathLength')).toBe(false);
});

test('an alpha-zero interior stays clear without discarding a red stroke', () => {
  const result = build('<rect width="90" height="40" fill="rgba(0,0,0,0)" stroke="rgb(255,0,0)"/>');

  if ('issue' in result) throw new Error(result.issue);

  expect(result.element.getAttribute('fill')).toBe('none');
  expect(result.element.getAttribute('stroke')).toBe('rgb(255,0,0)');
});

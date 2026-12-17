import path from 'node:path';

import NS from '@core/app/constants/namespaces';
import { readPaths, shapePath } from '@core/app/svgedit/dashes/geometry';
import { isSegmentedJobPath } from '@core/app/svgedit/dashes/jobScene';
import { isKerfJobPath } from '@core/app/svgedit/kerf/jobScene';
import { prepareCutScene } from '@core/app/svgedit/prepareCutScene';

import { commonLineJobScene, isCommonLineJobPath } from './jobScene';

jest.mock('@core/helpers/i18n', () => ({ lang: { beambox: { right_panel: { laser_panel: {} } } } }));
jest.mock('@core/app/svgedit/canvases/scope', () => ({
  pruneToCanvas: (root: Element, id: string) => {
    for (const layer of root.querySelectorAll('g.layer[data-canvas]')) {
      if (layer.getAttribute('data-canvas') !== id) layer.remove();
    }
  },
}));

const svg = (body: string) =>
  new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">' + body + '</svg>', 'image/svg+xml')
    .documentElement;

const layer = (content: string, attrs = '') =>
  '<g class="layer" data-common-line="1" fill="none" stroke="black" ' + attrs + '>' + content + '</g>';
const line = '<line x2="100"/>';
const travel = (root: Element) =>
  Array.from(root.querySelectorAll('path,rect,line,polygon,polyline')).reduce(
    (sum, item) => sum + readPaths(shapePath(item)).length / 10,
    0,
  );

// jsdom has no SVGTransformList. Supply the same matrices a detached browser SVG returns.
beforeAll(() => {
  Object.defineProperty(SVGElement.prototype, 'transform', {
    configurable: true,
    get() {
      const values = this.getAttribute('transform')?.match(/^matrix\((.*)\)$/)?.[1];
      const [a, b, c, d, e, f] = values ? values.split(/[ ,]+/).map(Number) : [];

      return { baseVal: { getItem: () => ({ matrix: { a, b, c, d, e, f } }), numberOfItems: values ? 1 : 0 } };
    },
  });
});
afterAll(() => Reflect.deleteProperty(SVGElement.prototype, 'transform'));

it('round trips the layer setting and editable geometry through the project sanitizer', async () => {
  const lib = path.resolve(__dirname, '../../../../../public/js/lib');
  const edit = {
    browser: { isGecko: () => false },
    getReverseNS: () => Object.fromEntries(Object.entries(NS).map(([key, value]) => [value, key])),
    NS,
    sanitize: {} as { sanitizeSvg: (node: Element) => void },
    utilities: {
      getHref: (node: Element) => node.getAttributeNS(NS.XLINK, 'href'),
      getUrlFromAttr: (value: string) => value.match(/^url\((.+)\)$/)?.[1],
    },
  };
  const source = svg(layer(line + line));
  const opened = new DOMParser().parseFromString(new XMLSerializer().serializeToString(source), 'image/svg+xml');

  Object.assign(globalThis, { $: require(path.join(lib, 'jquery-1.11.0.min.js')), svgedit: edit });
  try {
    require(path.join(lib, 'svgeditor/sanitize.js'));
    edit.sanitize.sanitizeSvg(opened.documentElement);
    expect(opened.querySelector('g')!.getAttribute('data-common-line')).toBe('1');
    expect(travel(await prepareCutScene(opened.documentElement))).toBe(10);
    expect(opened.querySelectorAll('line')).toHaveLength(2);
  } finally {
    Reflect.deleteProperty(globalThis, '$');
    Reflect.deleteProperty(globalThis, 'svgedit');
  }
});

it('cuts the 66 dividers of a 4 × 10 grid once per pass without changing the 40 originals', async () => {
  const rectangles = Array.from(
    { length: 40 },
    (_, i) =>
      '<rect stroke="#333" fill="none" fill-opacity="0" width="700" height="200" x="' +
      (i % 4) * 700 +
      '" y="' +
      Math.floor(i / 4) * 200 +
      '"/>',
  ).join('');
  const source = svg(layer(rectangles, 'data-repeat="2" data-module="15" data-speed="10" data-strength="55"'));
  const original = source.outerHTML;
  const job = await prepareCutScene(source, undefined, 'fbm1');

  expect(travel(source)).toBeCloseTo(7200);
  expect(travel(job)).toBeCloseTo(4080);
  expect(job.querySelector('g[data-repeat="2"][data-speed="10"][data-strength="55"]')).not.toBeNull();
  expect(source.outerHTML).toBe(original);
  expect(await prepareCutScene(job)).toBe(job);
  source.firstElementChild!.removeAttribute('data-common-line');
  expect(await prepareCutScene(source)).toBe(source);
  expect(travel(source)).toBeCloseTo(7200);
});

it('retains the exact union of partial, reversed, nested and triple overlaps and never bridges gaps', () => {
  const source = svg(
    layer(
      '<path id="a" d="M30 0h40 M0 10h30 M80 10h20"/>' +
        '<polyline id="b" points="100,0 50,0 0,0"/>' +
        '<line id="c" x1="20" x2="60"/><line id="d" x1="120" x2="60"/>' +
        '<line id="e" x1="30" x2="50" y1="10" y2="10"/>',
    ),
  );
  const job = commonLineJobScene(source);

  expect(travel(job)).toBeCloseTo(19);
  expect(job.querySelector('#a')!.getAttribute('d')).toBe('M60 0L70 0M0 10L30 10M80 10L100 10');
  expect(job.querySelector('#b')!.getAttribute('d')).toBe('M100 0L70 0M50 0L0 0');
  expect(job.querySelector('#d')!.getAttribute('d')).toBe('M120 0L100 0');
  expect(job.querySelector('#e')!.localName).toBe('line');
});

it('handles nested transforms, reflection and nonuniform scale and writes local coordinates', () => {
  const job = commonLineJobScene(
    svg(
      layer(
        '<g transform="matrix(0 2 3 0 20 0)"><g transform="matrix(-1 0 0 1 60 0)">' +
          '<line id="part" x2="60" stroke="#333" vector-effect="non-scaling-stroke"/></g></g>' +
          '<line x1="20" x2="20" y1="-10" y2="40"/>',
      ),
    ),
  );
  const part = job.querySelector('#part')!;

  expect(part.getAttribute('d')).toBe('M0 0L40 0');
  expect(part.getAttribute('stroke')).toBe('#333');
  expect(part.getAttribute('vector-effect')).toBe('non-scaling-stroke');
  expect(part.parentElement!.getAttribute('transform')).toBe('matrix(-1 0 0 1 60 0)');
});

it('preserves diagonal crossings, endpoints, tiny gaps and distinct parallel lines', () => {
  const source = svg(
    layer(
      '<path d="M0 0L100 100 M100 100L150 150 M150.001 150.001L160 160"/>' +
        '<path d="M100 0L0 100 M0 0.00002L100 100.00002"/>' +
        '<path id="duplicate" d="M100 100L0 0"/>',
    ),
  );
  const job = commonLineJobScene(source);

  expect(job.querySelector('#duplicate')).toBeNull();
  expect(job.querySelectorAll('path')).toHaveLength(2);
  expect(travel(source) - travel(job)).toBeCloseTo(Math.SQRT2 * 10, 8);
});

it.each([
  'rgb(0 0 0 / 0)',
  'rgb(0, 0, 0, 0)',
  'hsl(120 50% 50% / 0%)',
  'color-mix(in srgb, transparent, transparent)',
  ' transparent ',
])('never removes a real cut behind an overlapping transparent stroke (%s)', (stroke) => {
  const source = svg(layer(`<line x2="100" stroke="${stroke}"/><line id="real" x2="100"/>`));

  expect(commonLineJobScene(source).querySelector('#real')).not.toBeNull();
});

it('only modifies eligible strokes, never references, filled, hidden, raster, dashed, curved or clipped art', () => {
  const keep = [
    '<g fill="black"><rect width="100" height="10"/></g>',
    '<g style="display:none">' + line + '</g>',
    '<g stroke-dasharray="4 2">' + line + '</g>',
    '<g clip-path="url(#clip)">' + line + '</g>',
    '<g mask="url(#mask)">' + line + '</g>',
    '<g filter="url(#shadow)">' + line + '</g>',
    '<g transform="matrix(0 0 0 1 0 0)">' + line + '</g>',
    '<g transform="bad">' + line + '</g>',
    '<path d="M0 0H100Q112 34 35 34"/>',
    '<path d="M0 0H100L3"/>',
    '<rect width="100" height="10" rx="2"/>',
    '<image width="100" height="10"/>',
    '<line id="shared" x2="100"/><use href="#shared"/>',
    '<g id="group">' + line + '</g><use href="#group"/>',
    '<line stroke="none" x2="100"/>',
    '<line stroke-opacity="0" x2="100"/>',
    '<line stroke="transparent" x2="100"/>',
    '<line style="stroke: rgba(0,0,0,0)" x2="100"/>',
    '<line stroke-width="0px" x2="100"/>',
  ].join('');
  const source = svg(layer(keep + line + line));
  const job = commonLineJobScene(source);

  expect(job.querySelector('g')!.innerHTML).toBe(svg(layer(keep + line)).querySelector('g')!.innerHTML);
});

it('does not let missing paint or a default fill erase a cut', () => {
  const root = svg(
    '<g class="layer" data-common-line="1"><line x2="100"/><path d="M0 0h100" stroke="black"/>' +
      '<line id="visible" stroke="blue" x2="100"/><line id="second" stroke="blue" x2="100"/></g>',
  );
  const job = commonLineJobScene(root);

  expect(job.querySelector('#visible')).not.toBeNull();
  expect(job.querySelector('#second')).toBeNull();
  expect(job.querySelectorAll('line,path')).toHaveLength(3);
});

it('keeps settings independent on the active canvas and never merges across layers', () => {
  const source = svg(
    layer(line + line, 'data-canvas="other"') +
      layer(line + line, 'data-canvas="active"') +
      layer(line, 'data-canvas="active" data-speed="12"') +
      '<g class="layer">' +
      line +
      line +
      '</g>',
  );

  expect(travel(commonLineJobScene(source, 'active'))).toBe(40);
  expect(travel(source)).toBe(70);
});

it.each(['data-module="5"', 'data-ref="1"', 'data-repeat="0"', 'data-kerf="0.1"', 'data-fullcolor="1"'])(
  'does not process %s',
  (attrs) => {
    const root = svg(layer(line + line, attrs));

    expect(commonLineJobScene(root)).toBe(root);
  },
);

it('preserves excluded workareas, inner engraving and disabled layers', () => {
  const root = svg(layer(line + line));

  expect(commonLineJobScene(root, undefined, 'fuv1')).toBe(root);
  expect(commonLineJobScene(root, undefined, 'fpm1')).toBe(root);
  root.setAttribute('data-inner-engraving', 'true');
  expect(commonLineJobScene(root)).toBe(root);
});

it('preserves serializer precision markers and processes kerf and dashes independently', async () => {
  const root = svg(
    layer(line + '<line id="part" x1="20" x2="120"/><line id="dash" x2="100" stroke-dasharray="10 10"/>') +
      layer('<rect id="kerf" width="100" height="50"/>', 'data-kerf="0.2"'),
  );
  const output = await prepareCutScene(root);

  expect(isCommonLineJobPath(output.querySelector('#part')!)).toBe(true);
  expect(isSegmentedJobPath(output.querySelector('#dash')!)).toBe(true);
  expect(isKerfJobPath(output.querySelector('#kerf')!)).toBe(true);
  expect(output.querySelector('#part')!.getAttribute('d')).toBe('M100 0L120 0');
  expect(output.querySelector('#kerf')!.getAttribute('d')).toContain('M-1 -1');
  expect(root.querySelectorAll('path')).toHaveLength(0);
});

it('processes dense coincident lines and abandons an over-budget layer before making changes', () => {
  const root = svg(
    layer('<path d="' + 'M0 0H100'.repeat(10000) + '"/>') +
      layer(line + line + '<g>'.repeat(62) + line + '</g>'.repeat(62)),
  );
  const job = commonLineJobScene(root);

  expect(job.querySelector('path')!.getAttribute('d')).toBe('M0 0L100 0');
  expect(job.lastElementChild!.innerHTML).toBe(root.lastElementChild!.innerHTML);
});

it.each(['display=" none "', 'visibility=" HIDDEN "', 'stroke-width="calc(0px)"'])(
  'an invisible stroke with %s cannot suppress a real cut',
  (attrs) => {
    const source = svg(layer(`<line x2="100" ${attrs}/><line id="real" x2="100"/>`));

    expect(commonLineJobScene(source).querySelector('#real')).not.toBeNull();
  },
);

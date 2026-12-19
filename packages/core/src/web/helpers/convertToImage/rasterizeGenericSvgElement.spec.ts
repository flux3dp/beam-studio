import NS from '@core/app/constants/namespaces';
import { renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';

import { convertGroupToImage } from './convertGroupToImage';
import { createAndFinalizeImage } from './createAndFinalizeImage';
import { getPngUrlFromSvg } from './getPngUrlFromSvg';
import { rasterizeGenericSvgElement } from './rasterizeGenericSvgElement';

jest.mock('@core/app/actions/beambox/constant', () => ({ dpmm: 10 }));
jest.mock('@core/app/svgedit/history/history', () => ({ BatchCommand: jest.fn() }));
jest.mock('@core/app/svgedit/utils/renderedLocalMatrix', () => ({ renderedLocalMatrix: jest.fn() }));
jest.mock('@core/app/svgedit/group/group', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/app/svgedit/transform/rotation', () => ({}));
jest.mock('../layer/layer-config-helper', () => ({ getLayerDpmm: () => 20 }));
jest.mock('../layer/layer-helper', () => ({ getObjectLayer: () => ({ elem: document.querySelector('svg') }) }));
jest.mock('./getPngUrlFromSvg', () => ({ getPngUrlFromSvg: jest.fn() }));
jest.mock('./createAndFinalizeImage', () => ({ createAndFinalizeImage: jest.fn() }));

const identity = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const draw = jest.mocked(getPngUrlFromSvg);
const finish = jest.mocked(createAndFinalizeImage);

function mount(markup: string) {
  const root = document.createElementNS(NS.SVG, 'svg');

  root.innerHTML = markup;
  document.body.append(root);

  const element = root.lastElementChild as SVGGElement;

  Object.defineProperty(element, 'getBBox', { value: jest.fn(() => ({ height: 210, width: 280, x: 330, y: 380 })) });

  return element;
}

beforeEach(() => {
  jest.mocked(renderedLocalMatrix).mockReturnValue(identity as DOMMatrix);
  draw.mockResolvedValue('data:image/png;base64,AA==');
  jest.spyOn(window, 'getComputedStyle').mockImplementation(
    (element) =>
      ({
        stroke: element.getAttribute('stroke') ?? 'none',
        strokeWidth: element.getAttribute('stroke-width') ?? '1',
      }) as CSSStyleDeclaration,
  );
});

afterEach(() => {
  document.body.replaceChildren();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it.each(['<rect/>', '<rect fill="black" fill-opacity="0"/>'])(
  'keeps default and transparent fills without adding a contour for %s',
  async (markup) => {
    const svgElement = mount(markup);

    await rasterizeGenericSvgElement({ svgElement });

    const [wrapper, options] = draw.mock.calls[0];

    expect(wrapper.lastElementChild?.outerHTML).toBe(svgElement.outerHTML);
    expect(options).toEqual({ monochrome: true, scale: 2 });
    expect(wrapper.getAttribute('viewBox')).toBe('330 380 280 210');
    expect(finish.mock.calls[0][0].rasterized).toBe(true);
  },
);

it('pads an explicit stroke on both axes in drawing units, regardless of fill', async () => {
  const svgElement = mount('<rect fill="black" stroke="black" stroke-width="50"/>');

  await rasterizeGenericSvgElement({ svgElement });
  expect(draw.mock.calls[0][0].getAttribute('viewBox')).toBe('305 355 330 260');
});

it.each([
  ['translate(300 120)', { ...identity, e: 300, f: 120 }, '630 500 280 210'],
  ['rotate(90 300 300)', { a: 0, b: 1, c: -1, d: 0, e: 600, f: 0 }, '10 330 210 280'],
] as const)('captures %s once in the raster frame without a second bitmap rotation', async (transform, matrix, box) => {
  const svgElement = mount(`<rect transform="${transform}"/>`);

  jest.mocked(renderedLocalMatrix).mockReturnValue(matrix as DOMMatrix);
  await rasterizeGenericSvgElement({ svgElement });

  const wrapper = draw.mock.calls[0][0];

  expect(wrapper.getAttribute('viewBox')).toBe(box);
  expect(wrapper.lastElementChild?.getAttribute('transform')).toBe(transform);
  expect(finish.mock.calls[0][0].angle).toBeUndefined();
});

it('composites nested paint, hidden children and metadata once with only the referenced definitions', async () => {
  const svgElement = mount(
    '<defs><clipPath id="first"/><clipPath id="second" clip-path="url(#first)"/><mask id="unrelated"/></defs>' +
      '<g opacity=".2" fill-rule="evenodd" stroke-dasharray="15 30"><title>Panel</title>' +
      '<path d="M0 0H5V5Z" clip-path="url(#second)"/><rect display="none"/></g>',
  );
  const recurse = jest.fn();

  await convertGroupToImage({ isToSelect: true, svgElement }, recurse);

  expect(recurse).not.toHaveBeenCalled();
  expect(draw).toHaveBeenCalledTimes(1);

  const wrapper = draw.mock.calls[0][0];

  expect(Array.from(wrapper.querySelectorAll('defs > *'), (el) => el.id)).toEqual(['second', 'first']);
  expect(wrapper.lastElementChild?.outerHTML).toBe(svgElement.outerHTML);
  expect(svgElement.getBBox).toHaveBeenCalledTimes(1);
});

it('discards a stale conversion after an edit while decoding', async () => {
  const svgElement = mount('<rect/>');

  draw.mockImplementationOnce(async () => {
    svgElement.setAttribute('width', '60');

    return 'data:image/png;base64,AA==';
  });
  await expect(rasterizeGenericSvgElement({ svgElement })).resolves.toBeUndefined();
  expect(finish).not.toHaveBeenCalled();
});

it('uses the drawing viewport for relative widths and the object bounds for raster memory', async () => {
  const svgElement = mount('<rect x="10%" width="8%"/>');

  Object.defineProperty(svgElement, 'viewportElement', {
    value: { viewBox: { baseVal: { height: 3750, width: 4000 } } },
  });
  await rasterizeGenericSvgElement({ svgElement });

  const [wrapper] = draw.mock.calls[0];

  expect(wrapper.getAttribute('width')).toBe('280');
  expect(wrapper.querySelector('svg')?.getAttribute('width')).toBe('4000');
  expect(wrapper.querySelector('rect')?.getAttribute('x')).toBe('10%');
});

it('includes transformed child paint in the enclosing group raster', async () => {
  const svgElement = mount('<g><rect stroke="red" stroke-width="24"/></g>');
  const local = { ...identity, a: 3, d: 3 };

  Object.defineProperty(svgElement.parentNode, 'getScreenCTM', {
    value: () => ({ inverse: () => ({ multiply: () => local }) }),
  });
  Object.defineProperty(svgElement.firstElementChild, 'getScreenCTM', { value: () => local });
  await rasterizeGenericSvgElement({ svgElement });
  expect(draw.mock.calls[0][0].getAttribute('viewBox')).toBe('294 344 352 282');
});

it('composites embedded PNGs with their vector siblings in one operation', async () => {
  const svgElement = mount('<g opacity=".5"><rect/><image/></g>');
  const recurse = jest.fn();

  Object.defineProperty(svgElement.lastElementChild, 'href', { value: { baseVal: 'data:image/png;base64,AA==' } });
  await convertGroupToImage({ isToSelect: true, svgElement }, recurse);
  expect(recurse).not.toHaveBeenCalled();
  expect(draw.mock.calls[0][0].querySelector('g image')).toBeTruthy();
  expect(finish).toHaveBeenCalledTimes(1);
});

import updateImageDisplay from '@core/helpers/image/updateImageDisplay';
import setElementsColor from './setElementsColor';

jest.mock('@core/app/svgedit/bitmapInstances/display', () => ({}));
jest.mock('@core/helpers/color/printingColorFilter', () => jest.fn());
jest.mock('@core/helpers/image/updateImageDisplay', () => jest.fn());
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ reRenderImageSymbol: jest.fn() }));

const group = (xml: string) =>
  new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">' + xml + '</svg>', 'image/svg+xml')
    .documentElement.firstElementChild!;

it('retains inherited cut paint on file load and a single-object recolor, respecting nearer child overrides', async () => {
  const parent = group('<g fill="none" stroke="black"> <g><path/><rect fill="red"/><g fill="blue"><path/></g></g></g>');
  const [cut, filled] = parent.querySelectorAll('path');

  await setElementsColor([parent], 'red');
  expect(cut.hasAttribute('fill')).toBe(false);
  expect(cut.hasAttribute('fill-opacity')).toBe(false);
  expect(parent.querySelector('rect')?.getAttribute('fill')).toBe('red');
  expect(filled.getAttribute('fill')).toBe('red');
  await setElementsColor([cut], 'blue');
  expect(cut.hasAttribute('fill')).toBe(false);
  expect(parent.getAttribute('fill')).toBe('none');
});

it('respects group opacity and inline no-fill but leaves the default and full-color behavior intact', async () => {
  const parent = group(
    '<g><g style="fill-opacity:0"><path/><path fill-opacity="1"/></g><g style="fill:none"><path/></g><path/></g>',
  );
  const paths = Array.from(parent.querySelectorAll('path'));
  const original = parent.outerHTML;

  await setElementsColor([parent], 'orange', true);
  expect(parent.outerHTML).toBe(original);
  await setElementsColor([parent], 'orange');
  expect(paths.map((path) => path.getAttribute('fill'))).toEqual([null, 'orange', null, 'orange']);
});

it('recolors literal references within a detached fragment without touching the live artwork', async () => {
  const root = group('<g><symbol id="0.a"><path fill="blue"/></symbol><use href="#0.a"/></g>');

  document.body.innerHTML = '<svg><symbol id="0.a"><path fill="pink"/></symbol></svg>';
  await setElementsColor([root.querySelector('use')!], 'orange');
  expect(root.querySelector('path')!.getAttribute('fill')).toBe('orange');
  expect(document.querySelector('path')!.getAttribute('fill')).toBe('pink');
  document.body.innerHTML = '';
});

it('keeps the latest layer tint when an earlier bitmap repaint finishes last', async () => {
  const image = group('<image/>');
  const delayed = Promise.withResolvers<void>();

  jest.mocked(updateImageDisplay).mockReturnValueOnce(delayed.promise).mockResolvedValueOnce();

  const old = setElementsColor([image], '#123456');

  await setElementsColor([image], '#456789');
  delayed.resolve();
  await old;
  expect(image.getAttribute('filter')).toEqual('url(#filter#456789)');
});

it('preserves transparent cuts instead of applying the opaque layer color', async () => {
  const parent = group('<g fill="transparent"><rect stroke="red"/><path fill="TRANSPARENT"/><circle fill="blue"/></g>');

  await setElementsColor([parent], 'green');
  expect(parent.querySelector('rect')?.getAttribute('fill')).toBe('none');
  expect(parent.querySelector('rect')?.getAttribute('stroke')).toBe('green');
  expect(parent.querySelector('path')?.getAttribute('fill-opacity')).toBe('0');
  expect(parent.querySelector('circle')?.getAttribute('fill')).toBe('green');
});

it('preserves explicit widths on every child when returning the selection to its layer', async () => {
  document.body.innerHTML = '<svg><g><rect stroke-width="10"/><line stroke-width="5"/></g></svg>';

  await setElementsColor([document.querySelector('g')!], 'red', false, { preserveStrokeWidth: true });
  expect(document.querySelector('rect')!.getAttribute('stroke-width')).toBe('10');
  expect(document.querySelector('line')!.getAttribute('stroke-width')).toBe('5');
});

it('tints saved artwork without overwriting explicit or inherited fill opacity', async () => {
  const root = group('<g fill-opacity="0.35"><rect/><rect fill-opacity="0.7"/><rect fill-opacity="0"/></g>');
  const [inherited, explicit, clear] = root.querySelectorAll('rect');

  await setElementsColor([root], 'red', false, { preserveFillOpacity: true });

  expect(inherited.getAttribute('fill')).toBe('red');
  expect(inherited.hasAttribute('fill-opacity')).toBe(false);
  expect(root.getAttribute('fill-opacity')).toBe('0.35');
  expect(explicit.getAttribute('fill')).toBe('red');
  expect(explicit.getAttribute('fill-opacity')).toBe('0.7');
  expect(clear.getAttribute('fill-opacity')).toBe('0');
});

it('preserves cut outlines within a nested SVG and respects a nearer fill', async () => {
  const parent = group('<g><svg fill="none" stroke="black"><rect/><path fill="red"/></svg></g>');

  await setElementsColor([parent], 'blue');
  expect(parent.querySelector('rect')?.hasAttribute('fill')).toBe(false);
  expect(parent.querySelector('path')?.getAttribute('fill')).toBe('blue');
});

it.each([false, true])('keeps a local image filter during layer repaint (printing %s)', async (printing) => {
  const parent = group(`<g><image filter="url(#offset)"/><image filter="url('#quoted')"/></g>`);

  await setElementsColor([parent], '#333333', printing);

  expect(Array.from(parent.children, (image) => image.getAttribute('filter'))).toEqual([
    'url(#offset)',
    "url('#quoted')",
  ]);
});

it('replaces editor tints and drops nonlocal filters during layer repaint', async () => {
  const parent = group(
    '<g><image filter="url(#printing-color-filter-m)"/><image filter="url(https://example.invalid/f.svg#offset)"/></g>',
  );

  await setElementsColor([parent], '#333333');

  for (const image of parent.children) expect(image.getAttribute('filter')).toBe('url(#filter#333333)');
});

it('preserves local patterns and gradient strokes while recoloring ordinary paint', async () => {
  const parent = group(
    '<g fill="url(#pattern)"><path stroke="url(#fade)" stroke-width="12"/><path fill="#333" fill-opacity=".3"/></g>',
  );
  const [pattern, solid] = parent.querySelectorAll('path');

  await setElementsColor([parent], '#abcdef', false, { preserveFillOpacity: true, preserveStrokeWidth: true });

  expect(pattern.hasAttribute('fill')).toBe(false);
  expect(pattern.getAttribute('stroke')).toBe('url(#fade)');
  expect(pattern.getAttribute('stroke-width')).toBe('12');
  expect(solid.getAttribute('fill')).toBe('#abcdef');
  expect(solid.getAttribute('fill-opacity')).toBe('.3');
});

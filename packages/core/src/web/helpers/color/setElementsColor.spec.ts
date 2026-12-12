import setElementsColor from './setElementsColor';

jest.mock('@core/app/svgedit/bitmapInstances/display', () => ({}));
jest.mock('@core/app/svgedit/bitmapInstances/model', () => ({ isBitmap: () => false }));
jest.mock('@core/helpers/color/printingColorFilter', () => jest.fn());
jest.mock('@core/helpers/image/updateImageDisplay', () => jest.fn());
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({}));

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

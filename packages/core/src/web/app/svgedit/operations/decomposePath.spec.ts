import { drawingSubpaths, placeSubpath, subpathAttributes } from './decomposePath';

const path = () => document.createElementNS('http://www.w3.org/2000/svg', 'path');

it('leaves the original transform intact for undo, and transfers the complete placement to each part', () => {
  const source = path();

  source.setAttribute('transform', 'rotate(30 50 10) scale(2)');
  expect(subpathAttributes(source).transform).toBe('rotate(30 50 10) scale(2)');
  expect(source.getAttribute('transform')).toBe('rotate(30 50 10) scale(2)');
});

it('keeps drawn contours and skips isolated moves, including a move followed by close', () => {
  expect(drawingSubpaths('M1 1L5 4ZM2 3M4 5ZM10 7H15M9 5')).toEqual(['1 1L5 4Z', '10 7H15']);
});

it('preserves an explicit rotation origin for every contour', () => {
  const source = path();

  source.setAttribute('transform', 'rotate(30)');
  source.setAttribute('transform-origin', '800 900');
  expect(subpathAttributes(source)).toMatchObject({ transform: 'rotate(30)', 'transform-origin': '800 900' });
});

it('retains the dash period and phase on each subpath', () => {
  const source = path();

  source.setAttribute('stroke-dasharray', '20 10');
  source.setAttribute('stroke-dashoffset', '4');
  expect(subpathAttributes(source)).toMatchObject({ 'stroke-dasharray': '20 10', 'stroke-dashoffset': '4' });
});

it('replaces the source in place between neighbouring artwork', () => {
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const [behind, source, above, a, b] = [path(), path(), path(), path(), path()];

  layer.append(behind, source, above, a, b);
  placeSubpath(source, a);
  placeSubpath(source, b);
  source.remove();
  expect(Array.from(layer.children).every((node, index) => node === [behind, a, b, above][index])).toBe(true);
});

it('keeps an inline fill without inventing an outline or zero opacity', () => {
  const source = path();

  source.setAttribute('style', 'fill:#333;stroke:none');
  expect(subpathAttributes(source)).toMatchObject({ fill: source.style.fill, 'fill-opacity': '1', stroke: 'none' });
});

it('converts calibrated spaces to drawing units before splitting', () => {
  const source = path();

  source.setAttribute('pathLength', '100');
  source.setAttribute('stroke-dasharray', '2 1');
  Object.defineProperty(source, 'getTotalLength', { value: () => 3000 });
  expect(subpathAttributes(source)).toMatchObject({ 'stroke-dasharray': '60 30' });
});

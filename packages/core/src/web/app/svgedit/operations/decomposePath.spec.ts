import { placeSubpath, subpathAttributes } from './decomposePath';

const path = () => document.createElementNS('http://www.w3.org/2000/svg', 'path');

it('leaves the original transform intact for undo, and transfers the complete placement to each part', () => {
  const source = path();

  source.setAttribute('transform', 'rotate(30 50 10) scale(2)');
  expect(subpathAttributes(source).transform).toBe('rotate(30 50 10) scale(2)');
  expect(source.getAttribute('transform')).toBe('rotate(30 50 10) scale(2)');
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

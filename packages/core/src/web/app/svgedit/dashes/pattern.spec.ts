import { commonDashes, dashArray, dashOffset } from './pattern';

it('keeps a shared dash period and phase on a merged outline but does not guess mixed styles', () => {
  const [a, b] = ['rect', 'circle'].map((tag) => document.createElementNS('http://www.w3.org/2000/svg', tag));

  a.setAttribute(dashArray, '20,10');
  expect(commonDashes([a, b])).toEqual({});
  b.setAttribute(dashArray, '20 10');
  expect(commonDashes([a, b])).toEqual({ [dashArray]: '20 10' });
  b.setAttribute(dashOffset, '3');
  expect(commonDashes([a, b])).toEqual({});
  a.setAttribute(dashOffset, '3');
  expect(commonDashes([a, b])).toEqual({ [dashArray]: '20 10', [dashOffset]: '3' });
});

it('recognizes SVG pixel patterns without accepting unrelated units', () => {
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

  rect.setAttribute(dashArray, '18px 12px');
  rect.setAttribute(dashOffset, '-5px');
  expect(commonDashes([rect])).toEqual({ [dashArray]: '18 12', [dashOffset]: '-5' });
  rect.setAttribute(dashArray, '18% 12%');
  expect(commonDashes([rect])).toEqual({});
});

it('prefers an inline pattern and offset to stale attributes', () => {
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');

  line.setAttribute(dashArray, '5 11');
  line.setAttribute('style', 'stroke-dasharray:20px 10px;stroke-dashoffset:7px');
  expect(commonDashes([line])).toEqual({ [dashArray]: '20 10', [dashOffset]: '7' });
});

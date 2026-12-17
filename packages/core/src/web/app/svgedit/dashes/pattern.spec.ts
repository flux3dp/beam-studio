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

import { isTransparentPaint } from './isTransparentPaint';

test.each(['none', ' transparent ', '#FFF0', '#11223300', 'rgba(50, 60, 70, 0)', 'rgb(10 20 30 / 0%)'])(
  'recognizes invisible paint %s',
  (paint) => expect(isTransparentPaint(paint)).toBe(true),
);
test.each([null, undefined, 'rgb(255, 0, 0)', '#000', '#fff1', '#00000001', 'rgb(1 2 3 / 0.1)', 'url(#paint)'])(
  'does not discard %s',
  (paint) => expect(isTransparentPaint(paint)).toBe(false),
);

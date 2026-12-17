import { convertPitch } from './baseline';

test('preview the achievable distance, including decimal commas', () => {
  expect(convertPitch(23, '32.30')?.mm).toBeCloseTo(32.2);
  expect(convertPitch(23, '32.30')?.ratio).toBe(1.4);
  expect(convertPitch(23, '34,5')).toEqual({ mm: 34.5, ratio: 1.5 });
  expect(convertPitch(20, '16')).toEqual({ mm: 16, ratio: 0.8 });
});
test.each(['', '0', '1.2.3', '15.99', '-3', 'Infinity', '16 mm'])('reject %s', (v) =>
  expect(convertPitch(20, v)).toBeNull(),
);

test('rounds a requested half step to the higher hundredth of a multiplier', () => {
  expect(convertPitch(20, '28.9')?.ratio).toBe(1.45);
  expect(convertPitch(20, '28.899')?.ratio).toBe(1.44);
});

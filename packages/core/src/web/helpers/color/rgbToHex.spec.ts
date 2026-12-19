import rgbToHex from './rgbToHex';

it('rounds half-channel percentages up consistently with CSS colors', () => {
  expect(rgbToHex('rgb(100%, 50%, 0%)')).toBe('#FF8000');
  expect(rgbToHex('rgb(50%, 0%, 50%)')).toBe('#800080');
});

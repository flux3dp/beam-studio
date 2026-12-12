import { chooseTint, defaultTint, finishes, getFinish } from './materials';

describe('acrylic stock', () => {
  test('starts black for black engraving and cutting presets, including opaque acrylic', () => {
    expect(getFinish('opaque_acrylic')).toBe('acrylic');
    expect(defaultTint('black_acrylic_engraving')).toBe('black');
    expect(defaultTint('black_acrylic_3mm_cutting')).toBe('black');
    expect(defaultTint('acrylic_3mm_cutting')).toBe('aqua');
    expect(finishes.acrylic.roughness).toBeLessThan(finishes.wood.roughness);
  });

  test('clear retains the last tint for sliding back, colored swatches exit clear', () => {
    const transparent = chooseTint('clear', { tint: 'amber', transparency: 55 });

    expect(transparent).toEqual({ tint: 'amber', transparency: 100 });
    expect(chooseTint('black', transparent)).toEqual({ tint: 'black', transparency: 0 });
    expect(chooseTint('red', { tint: 'black', transparency: 48 })).toEqual({ tint: 'red', transparency: 48 });
  });
});

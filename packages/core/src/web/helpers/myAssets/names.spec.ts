import { countGraphemes, getDefaultName, matchesFilter } from './names';

describe('My Assets names', () => {
  test('offers the next free default name', () => {
    expect(getDefaultName('Artwork %d', [])).toBe('Artwork 1');
    expect(getDefaultName('Artwork %d', ['artwork 1', 'Artwork 2', 'Logo'])).toBe('Artwork 3');
    expect(getDefaultName('圖稿 %d', ['圖稿 1'])).toBe('圖稿 2');
  });

  test('counts what a person sees as one character once', () => {
    expect(countGraphemes('印章')).toBe(2);
    expect(countGraphemes('👨‍👩‍👧')).toBe(1);
  });

  test('filters by a trimmed, case-insensitive substring in any script', () => {
    expect(matchesFilter('Shop seal', ' SEAL ')).toBe(true);
    expect(matchesFilter('店章 2024', '店章')).toBe(true);
    expect(matchesFilter('ΑΣΤΡΑ', 'ΑΣ')).toBe(true);
    expect(matchesFilter('ΑΣΤΡΑ', 'ας')).toBe(true);
    expect(matchesFilter('Shop seal', 'logo')).toBe(false);
    expect(matchesFilter('Shop seal', '   ')).toBe(true);
  });
});

import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import MaterialThumbnail from './MaterialThumbnail';

describe('MaterialThumbnail', () => {
  test('shows the swatch photo, decorative and loaded lazily', () => {
    const { container } = render(<MaterialThumbnail material="wood_plywood" size={48} />);
    const tile = container.firstElementChild!;
    const img = tile.querySelector('img')!;

    expect(tile).toHaveAttribute('aria-hidden', 'true');
    expect(tile).toHaveClass('tile', 'size-48');
    expect(tile).toHaveAttribute('data-tone', 'wood');
    expect(img).toHaveAttribute('src', 'core-img/materials/basswood-plywood.jpg');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('loading', 'lazy');
  });

  test('a photo that cannot load gives way to its family’s tinted tile', () => {
    const { container } = render(<MaterialThumbnail material="leather" />);
    const tile = container.firstElementChild!;

    expect(tile.querySelector('img')).toHaveAttribute('src', 'core-img/materials/leather.jpg');
    fireEvent.error(tile.querySelector('img')!);
    expect(tile).toHaveAttribute('data-tone', 'leather');
    expect(tile).toHaveClass('size-32');
    expect(tile.querySelector('img')).toBeNull();
    expect(tile.querySelector('svg')).not.toBeNull();
  });

  test('falls back to the tile when the photo cannot load', () => {
    const { container } = render(<MaterialThumbnail material="mdf" />);

    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-tone="wood"] svg')).not.toBeNull();
  });

  test.each([
    ['custom', 'custom'],
    ['manual', 'neutral'],
    ['preset', 'neutral'],
  ] as const)('a %s tile is toned %s', (kind, tone) => {
    const { container } = render(<MaterialThumbnail kind={kind} material="wood" />);

    expect(container.firstElementChild).toHaveAttribute('data-tone', tone);
    expect(container.querySelector('img')).toBeNull();
  });

  test('an unknown material gets the neutral tile', () => {
    const { container } = render(<MaterialThumbnail material="unobtainium" size={16} />);

    expect(container.firstElementChild).toHaveAttribute('data-tone', 'neutral');
    expect(container.firstElementChild).toHaveClass('size-16');
  });
});

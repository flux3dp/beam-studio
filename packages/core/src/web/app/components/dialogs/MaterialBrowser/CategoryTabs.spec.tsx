import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import type { Material } from '@core/interfaces/IMaterial';

import CategoryTabs from './CategoryTabs';
import { useMaterialBrowserStore } from './useMaterialBrowserStore';

const materials: Material[] = [
  { category: 'metal', id: 'steel', name: 'Steel', presets: [] },
  { category: 'acrylic', id: 'acrylic', name: 'Acrylic', presets: [] },
];

describe('CategoryTabs', () => {
  beforeEach(() => useMaterialBrowserStore.getState().reset());

  test('starts on all available materials even when there is no wood', () => {
    render(<CategoryTabs favoritesCount={0} resultCount={0} searching={false} visibleMaterials={materials} />);

    expect(screen.getByRole('tab', { name: 'All (2)', selected: true })).toBeInTheDocument();
    fireEvent.click(screen.getByText('Metal (1)'));
    expect(useMaterialBrowserStore.getState().activeTab).toBe('metal');
  });

  test('All clears search and is the fallback after removing the last favorite', () => {
    useMaterialBrowserStore.getState().reset({ activeTab: 'favorites', query: 'steel' });

    const { rerender } = render(
      <CategoryTabs favoritesCount={1} resultCount={1} searching visibleMaterials={materials} />,
    );

    fireEvent.click(screen.getByText('All (2)'));
    expect(useMaterialBrowserStore.getState()).toMatchObject({ activeTab: 'all', query: '' });
    fireEvent.click(screen.getByText('Favorites'));
    rerender(<CategoryTabs favoritesCount={0} resultCount={0} searching={false} visibleMaterials={materials} />);
    expect(screen.getByRole('tab', { name: 'All (2)', selected: true })).toBeInTheDocument();
  });
});

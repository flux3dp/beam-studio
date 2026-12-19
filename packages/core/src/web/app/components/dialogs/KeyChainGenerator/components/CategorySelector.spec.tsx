import React from 'react';

import { render, screen } from '@testing-library/react';

import { iconTextLeft, text } from '../constants/categories/customShapes';

import CategorySelector from './CategorySelector';

it('distinguishes the text-only and icon-with-text templates by accessible name', () => {
  render(
    <CategorySelector categories={[text, iconTextLeft]} currentCategoryId={text.id} onCategoryChange={jest.fn()} />,
  );
  expect(screen.getByRole('button', { name: 'Text', pressed: true })).toHaveAttribute('title', 'Text');
  expect(screen.getByRole('button', { name: 'Element + Text' })).toHaveAttribute('title', 'Element + Text');
});

import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

import { fluxPicks } from '@core/helpers/projectTemplates/fluxPicks';
import type { CatalogEntry } from '@core/helpers/projectTemplates/types';

import DetailPreview from './DetailPreview';

const mockPreview = jest.fn();

jest.mock('@core/helpers/menubar/exampleFiles', () => ({}));
jest.mock('@core/helpers/projectTemplates/loadAssembly', () => ({
  loadAssembly: async () => jest.requireActual('@core/helpers/projectTemplates/assembly'),
}));
jest.mock('./previewAssembly', () => ({ previewAssembly: (...args: unknown[]) => mockPreview(...args) }));
jest.mock('uuid', () => ({ v4: () => 'test' }));

const item = fluxPicks.find(({ id }) => id === 'layered-tiger-head')!;
const variant = item.variants[0];
const entry: CatalogEntry = { item, key: 'tiger', kind: 'template', variant, workarea: variant.workarea };

beforeEach(() => {
  jest.clearAllMocks();
});

it('defaults to 3D, keeps the orbit while viewing the image and releases the view on close', async () => {
  const dispose = jest.fn();

  mockPreview.mockResolvedValue(dispose);

  const { findByRole, getByRole, queryByRole, unmount } = render(<DetailPreview entry={entry} title="Tiger" />);
  const model = await findByRole('button', { name: '3D', pressed: true });

  await waitFor(() => expect(mockPreview).toHaveBeenCalledTimes(1));
  expect(getByRole('img', { name: 'Tiger 3D' })).toBeVisible();
  fireEvent.click(getByRole('button', { name: 'Image' }));
  expect(getByRole('img', { name: 'Tiger' })).toHaveAttribute('src', item.thumbnail);
  expect(queryByRole('img', { name: 'Tiger 3D' })).toBeNull();
  fireEvent.click(model);
  expect(getByRole('img', { name: 'Tiger 3D' })).toBeVisible();
  expect(mockPreview).toHaveBeenCalledTimes(1);
  expect(dispose).not.toHaveBeenCalled();
  unmount();
  expect(dispose).toHaveBeenCalledTimes(1);
});

it('keeps a photo-only detail for a variant without an exact layout', async () => {
  const stale = { ...entry, variant: { ...variant, checksum: 'changed' } };
  const { getByRole, queryByRole } = render(<DetailPreview entry={stale} title="Tiger" />);

  await act(async () => {});
  expect(mockPreview).not.toHaveBeenCalled();
  expect(queryByRole('button', { name: '3D' })).toBeNull();
  expect(getByRole('img', { name: 'Tiger' })).toBeVisible();
});

it('falls back to the photo on failure', async () => {
  const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});

  try {
    mockPreview.mockRejectedValue(new Error('WebGL unavailable'));

    const { getByRole, queryByRole } = render(<DetailPreview entry={entry} title="Tiger" />);

    await waitFor(() => expect(warning).toHaveBeenCalledWith('Template preview unavailable', expect.any(Error)));
    expect(queryByRole('button', { name: '3D' })).toBeNull();
    expect(getByRole('img', { name: 'Tiger' })).toBeVisible();
  } finally {
    warning.mockRestore();
  }
});

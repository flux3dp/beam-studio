import React, { act } from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

const mockAddToHistory = jest.fn();
const mockSelectElement = jest.fn();

jest.mock('@core/app/contexts/ElementPanelContext', () => ({
  ElementPanelContext: React.createContext({
    addToHistory: mockAddToHistory,
    selectElement: mockSelectElement,
  }),
}));

jest.mock('@core/helpers/web-need-connection-helper', () => (callback) => callback());

import { ElementLibraryContext } from '../MyAssets/ElementLibraryContext';

import NPElement from './NPElement';

describe('test NPElement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render correctly', async () => {
    const { container, getByRole, queryByRole } = render(
      <NPElement icon={{ id: '1234', thumbnail_url: 'img_thumbnail_url' }} />,
    );

    expect(container).toMatchSnapshot();

    // still loading: no button to focus or click
    expect(queryByRole('button')).not.toBeInTheDocument();
    fireEvent.click(container.querySelector('.icon')!);
    expect(mockAddToHistory).not.toHaveBeenCalled();

    fireEvent.load(container.querySelector('img')!);
    expect(container).toMatchSnapshot();

    const button = getByRole('button', { name: 'Icon 1234' });

    await act(async () => {
      fireEvent.click(button);
    });
    await waitFor(() => {
      expect(mockAddToHistory).toHaveBeenCalled();
      expect(mockAddToHistory).toHaveBeenCalledWith({
        npIcon: { id: '1234', thumbnail_url: 'img_thumbnail_url' },
        type: 'np',
      });
      expect(mockSelectElement).toHaveBeenCalledWith('np/1234');
    });
  });

  it('is named by where it is shown', () => {
    const { container, getByRole } = render(
      <NPElement contextLabel="Heart" icon={{ id: '123', thumbnail_url: 'img_thumbnail_url' }} />,
    );

    fireEvent.load(container.querySelector('img')!);
    expect(getByRole('button', { name: 'Heart, icon 123' })).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute('alt', '');
  });

  it('should render null when set hidden', async () => {
    const { container } = render(<NPElement icon={{ hidden: true, id: '1234', thumbnail_url: 'img_thumbnail_url' }} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('should render null when img error', async () => {
    const { container } = render(<NPElement icon={{ id: '1234', thumbnail_url: 'img_thumbnail_url' }} />);
    const img = container.querySelector('img')!;

    fireEvent.error(img);
    expect(container).toBeEmptyDOMElement();
  });

  it('while choosing favorites, keeps a reference without inserting or downloading anything', async () => {
    const toggleFavorite = jest.fn();
    const { container, getByRole } = render(
      <ElementLibraryContext value={{ choosing: true, favoriteKeys: new Set(['np/1234']), toggleFavorite } as any}>
        <NPElement icon={{ id: '1234', thumbnail_url: 'img_thumbnail_url' }} />
      </ElementLibraryContext>,
    );

    fireEvent.load(container.querySelector('img')!);

    const button = getByRole('button', { name: 'Icon 1234' });

    expect(button).toHaveAttribute('aria-pressed', 'true');

    await act(async () => {
      fireEvent.click(button);
    });

    expect(toggleFavorite).toHaveBeenCalledWith({ id: '1234', kind: 'np' });
    expect(mockSelectElement).not.toHaveBeenCalled();
    expect(mockAddToHistory).not.toHaveBeenCalled();
  });
});

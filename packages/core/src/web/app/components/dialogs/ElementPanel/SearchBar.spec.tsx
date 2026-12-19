import React, { act } from 'react';
import { fireEvent, render } from '@testing-library/react';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import { ContentType } from '@core/app/constants/element-panel-constants';

jest.mock('@core/app/contexts/ElementPanelContext', () => ({ ElementPanelContext: React.createContext({}) }));

const mockUpdateSearchContents = jest.fn();
const mockSetSearchKey = jest.fn();

import { message } from 'antd';

import SearchBar from './SearchBar';

describe('test SearchBar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render search bar and handle search correctly', () => {
    const { baseElement, getByRole, rerender } = render(
      <ElementPanelContext
        value={
          {
            activeSubType: 'shape',
            contentType: ContentType.SubType,
            setSearchKey: mockSetSearchKey,
            updateSearchContents: mockUpdateSearchContents,
          } as any
        }
      >
        <SearchBar />
      </ElementPanelContext>,
    );

    // Handle error when input is empty
    fireEvent.click(getByRole('button', { name: 'Search' }));
    expect(mockUpdateSearchContents).not.toHaveBeenCalled();
    expect(baseElement).toMatchSnapshot();

    // Handle search with enter
    const searchInput = baseElement.querySelector('.search-input input')!;

    expect(searchInput).toHaveAttribute('placeholder', 'Keyword or category, e.g. flower');

    act(() => {
      fireEvent.change(searchInput, { target: { value: '123' } });
    });
    expect(mockSetSearchKey).toHaveBeenCalledWith('123');
    rerender(
      <ElementPanelContext
        value={
          {
            activeSubType: 'shape',
            contentType: ContentType.Search,
            searchKey: '123',
            setSearchKey: mockSetSearchKey,
            updateSearchContents: mockUpdateSearchContents,
          } as any
        }
      >
        <SearchBar />
      </ElementPanelContext>,
    );
    fireEvent.keyDown(searchInput, { key: 'Enter' });
    expect(mockUpdateSearchContents).toHaveBeenCalledTimes(1);
    expect(mockUpdateSearchContents).toHaveBeenNthCalledWith(1, '123');

    // Handle search with button
    rerender(
      <ElementPanelContext
        value={
          {
            activeSubType: 'shape',
            contentType: ContentType.Search,
            searchKey: '321',
            setSearchKey: mockSetSearchKey,
            updateSearchContents: mockUpdateSearchContents,
          } as any
        }
      >
        <SearchBar />
      </ElementPanelContext>,
    );
    fireEvent.click(getByRole('button', { name: 'Search' }));
    expect(mockUpdateSearchContents).toHaveBeenCalledTimes(2);
    expect(mockUpdateSearchContents).toHaveBeenNthCalledWith(2, '321');

    // Clear search
    const clearButton = baseElement.querySelector('.ant-input-clear-icon')!;

    fireEvent.click(clearButton);
    expect(mockUpdateSearchContents).toHaveBeenCalledTimes(3);
    expect(mockUpdateSearchContents).toHaveBeenNthCalledWith(3, '');
  });

  it('returns focus to Search when the keyboard Back button disappears', () => {
    const header = (contentType: ContentType) => (
      <ElementPanelContext value={{ contentType, searchKey: '' } as any}>
        {contentType === ContentType.Search && <button type="button">Back</button>}
        <SearchBar />
      </ElementPanelContext>
    );
    const { getByRole, rerender } = render(header(ContentType.Search));

    getByRole('button', { name: 'Back' }).focus();
    rerender(header(ContentType.MainType));
    expect(getByRole('button', { name: 'Search' })).toHaveFocus();
  });

  it('should send any text to the search, keep focus and show no toast', () => {
    const errorSpy = jest.spyOn(message, 'error');
    const { getByRole } = render(
      <ElementPanelContext
        value={
          {
            contentType: ContentType.Search,
            searchKey: '花',
            setSearchKey: mockSetSearchKey,
            updateSearchContents: mockUpdateSearchContents,
          } as any
        }
      >
        <SearchBar />
      </ElementPanelContext>,
    );
    const input = getByRole('searchbox', { name: 'Search' });

    expect(input).toHaveAttribute('aria-describedby', 'element-panel-search-hints');
    expect(getByRole('button', { name: 'Search' })).toBeInTheDocument();

    input.focus();
    // Enter that only picks an input method candidate does not search
    fireEvent.keyDown(input, { isComposing: true, key: 'Enter' });
    fireEvent.keyUp(input, { key: 'Enter' });
    expect(mockUpdateSearchContents).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(mockUpdateSearchContents).toHaveBeenCalledWith('花');
    expect(errorSpy).not.toHaveBeenCalled();
    expect(input).toHaveFocus();
    expect(input).not.toHaveClass('ant-input-status-error');
  });
});

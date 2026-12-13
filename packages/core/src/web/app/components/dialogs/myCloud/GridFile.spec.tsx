import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { queryRequired } from '@mocks/queryRequired';

import { MyCloudContext } from '@core/app/contexts/MyCloudContext';
import type { IFile } from '@core/interfaces/IMyCloud';
import { useScreenStore } from '@core/app/stores/screenStore';

const mockFile: IFile = {
  created_at: '2024-01-09T04:14:36.801586Z',
  last_modified_at: '2024-01-09T06:42:04.824942Z',
  name: 'File name',
  size: 5788,
  thumbnail_url: 'https://s3/url',
  uuid: 'mock-uuid',
  workarea: 'fhexa1',
};

const mockOpen = jest.fn();
const mockDuplicate = jest.fn();
const mockDownload = jest.fn();
const mockRename = jest.fn();
const mockDelete = jest.fn();
const mockSetEditingId = jest.fn();
const mockSetSelectedId = jest.fn();

const mockContext: any = {
  editingId: null,
  fileOperation: {
    delete: mockDelete,
    download: mockDownload,
    duplicate: mockDuplicate,
    open: mockOpen,
    rename: mockRename,
  },
  selectedId: null,
  setEditingId: mockSetEditingId,
  setSelectedId: mockSetSelectedId,
};

jest.mock('@core/app/contexts/MyCloudContext', () => ({
  MyCloudContext: React.createContext(null),
}));

// The wording of a date depends on the ICU data of the Node version: formatFileDate has its own spec
jest.mock('@core/helpers/formatFileDate', () => () => 'mock-date');

import GridFile from './GridFile';

describe('test GridFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('should behave correctly', () => {
    const { baseElement, container, getByText, rerender } = render(
      <MyCloudContext value={mockContext}>
        <GridFile file={mockFile} />
      </MyCloudContext>,
    );

    expect(container).toMatchSnapshot();

    const previewImg = queryRequired(container, '.guide-lines');

    fireEvent.click(previewImg);
    expect(mockSetSelectedId).toHaveBeenCalledTimes(1);
    expect(mockSetSelectedId).toHaveBeenNthCalledWith(1, 'mock-uuid');
    fireEvent.doubleClick(previewImg);
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenNthCalledWith(1, mockFile);

    let dropdown = container.querySelector('.ant-dropdown');

    expect(dropdown).not.toBeInTheDocument();

    fireEvent.click(queryRequired(container, '.trigger'));
    dropdown = container.querySelector('.ant-dropdown');
    expect(dropdown).toBeInTheDocument();
    expect(dropdown).toHaveClass('overlay');
    expect(dropdown).not.toHaveClass('ant-dropdown-hidden');
    expect(container).toMatchSnapshot();
    expect(mockSetSelectedId).toHaveBeenCalledTimes(2);
    expect(mockSetSelectedId).toHaveBeenNthCalledWith(2, 'mock-uuid');

    fireEvent.click(getByText('Open'));
    expect(dropdown).toHaveClass('ant-dropdown-hidden');
    expect(mockOpen).toHaveBeenCalledTimes(2);
    expect(mockOpen).toHaveBeenNthCalledWith(2, mockFile);

    fireEvent.click(getByText('Rename'));
    expect(mockSetEditingId).toHaveBeenCalledTimes(1);
    expect(mockSetEditingId).toHaveBeenCalledWith('mock-uuid');
    rerender(
      <MyCloudContext value={{ ...mockContext, editingId: 'mock-uuid' }}>
        <GridFile file={mockFile} />
      </MyCloudContext>,
    );

    const input = queryRequired(container, '.edit');

    expect(input).toBeInTheDocument();
    expect(container).toMatchSnapshot();
    fireEvent.change(input, { target: { value: 'new name' } });
    fireEvent.blur(input);
    expect(mockRename).toHaveBeenCalledTimes(1);
    expect(mockRename).toHaveBeenCalledWith(mockFile, 'new name');

    rerender(
      <MyCloudContext value={mockContext}>
        <GridFile file={mockFile} />
      </MyCloudContext>,
    );

    fireEvent.click(getByText('Duplicate'));
    expect(mockDuplicate).toHaveBeenCalledTimes(1);
    expect(mockDuplicate).toHaveBeenCalledWith(mockFile);

    fireEvent.click(getByText('Download'));
    expect(mockDownload).toHaveBeenCalledTimes(1);
    expect(mockDownload).toHaveBeenCalledWith(mockFile);

    fireEvent.click(getByText('Delete'));

    const confirm = baseElement.querySelector('.ant-modal-root');

    expect(confirm).toBeInTheDocument();
    expect(baseElement).toMatchSnapshot();
    fireEvent.click(getByText('OK'));
    expect(mockDelete).toHaveBeenCalledTimes(1);
    expect(mockDelete).toHaveBeenCalledWith(mockFile);
  });

  test('should open on one click where the list says so, and never from its menu', () => {
    const { container, getByText } = render(
      <MyCloudContext value={{ ...mockContext, opensOnClick: true }}>
        <GridFile file={mockFile} />
      </MyCloudContext>,
    );

    expect(container.querySelector('.grid')).toHaveClass('shows-actions');

    // opening the menu and picking an action leave the file closed
    fireEvent.click(queryRequired(container, '.trigger'));
    expect(container.querySelector('.ant-dropdown')).toBeInTheDocument();
    expect(mockSetSelectedId).toHaveBeenCalledWith('mock-uuid');
    fireEvent.click(getByText('Rename'));
    expect(mockSetEditingId).toHaveBeenCalledWith('mock-uuid');
    expect(mockOpen).not.toHaveBeenCalled();

    const previewImg = queryRequired(container, '.guide-lines');

    // what a browser sends for a double click
    fireEvent.click(previewImg, { detail: 1 });
    fireEvent.click(previewImg, { detail: 2 });
    fireEvent.doubleClick(previewImg, { detail: 2 });
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenCalledWith(mockFile);
  });

  test('should rendered correctly in mobile', () => {
    useScreenStore.setState({ isMobile: true });

    const { container } = render(
      <MyCloudContext value={mockContext}>
        <GridFile file={mockFile} />
      </MyCloudContext>,
    );

    expect(container).toMatchSnapshot();

    const previewImg = queryRequired(container, '.guide-lines');

    fireEvent.click(previewImg);
    expect(mockSetSelectedId).toHaveBeenCalledTimes(1);
    expect(mockSetSelectedId).toHaveBeenNthCalledWith(1, 'mock-uuid');

    const dropdown = container.querySelector('.ant-dropdown');

    expect(dropdown).toBeInTheDocument();
    expect(dropdown).not.toHaveClass('ant-dropdown-hidden');
    fireEvent.doubleClick(previewImg);
    expect(mockOpen).not.toHaveBeenCalled();
  });
});

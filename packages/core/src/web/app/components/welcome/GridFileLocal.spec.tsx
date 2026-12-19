import React from 'react';

import { fireEvent, render } from '@testing-library/react';

import { queryRequired } from '@mocks/queryRequired';

const mockSetFileInAnotherTab = jest.fn();

jest.mock('@core/helpers/fileImportHelper', () => ({
  setFileInAnotherTab: mockSetFileInAnotherTab,
}));

const mockExists = jest.fn();

jest.mock('@core/implementations/fileSystem', () => ({
  exists: (...args) => mockExists(...args),
}));

// The wording of a date depends on the ICU data of the Node version: formatFileDate has its own spec
jest.mock('@core/helpers/formatFileDate', () => () => 'mock-date');

import GridFileLocal from './GridFileLocal';

const mockFile = {
  created_at: '2024-01-09T04:14:36.801586Z',
  last_modified_at: '2024-01-09T06:42:04.824942Z',
  name: 'File name',
  size: 5788,
  status: 'ok' as const,
  thumbnail_url: 'https://s3/url',
  uuid: 'mock-path',
  workarea: 'fhexa1',
};
const mockSetSelectedId = jest.fn();
const mockOnMissing = jest.fn();
const mockOnRemove = jest.fn();
const handlers = { onMissing: mockOnMissing, onRemove: mockOnRemove };

describe('test GridFileLocal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockExists.mockReturnValue(true);
  });

  it('inspects a recent file from its context menu without opening the editor', async () => {
    const { findByRole, getByRole } = render(
      <GridFileLocal {...handlers} file={mockFile} selectedId={null} setSelectedId={mockSetSelectedId} />,
    );

    fireEvent.contextMenu(getByRole('button'));
    fireEvent.click(await findByRole('menuitem', { name: /File info/ }));

    const dialog = await findByRole('dialog');

    expect(dialog).toHaveTextContent('mock-path');
    expect(dialog).toHaveTextContent('5.79 KB');
    expect(dialog).toHaveTextContent('2024');
    expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();
  });

  it('removes a missing record by keyboard without opening the editor', async () => {
    const { findByRole, getByRole } = render(
      <GridFileLocal
        {...handlers}
        file={{ ...mockFile, status: 'missing' }}
        selectedId={null}
        setSelectedId={mockSetSelectedId}
      />,
    );

    fireEvent.keyDown(getByRole('button'), { key: 'F10', shiftKey: true });
    fireEvent.click(await findByRole('menuitem', { name: /Remove from Recent Files/ }));
    expect(mockOnRemove).toHaveBeenCalledWith(mockFile.uuid);
    expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();
  });

  it('should render correctly', () => {
    const { container } = render(
      <GridFileLocal {...handlers} file={mockFile} selectedId={null} setSelectedId={mockSetSelectedId} />,
    );

    expect(container).toMatchSnapshot();

    const file = queryRequired(container, '.guide-lines');

    fireEvent.click(file);
    expect(mockSetSelectedId).toHaveBeenCalledWith('mock-path');
    expect(mockSetFileInAnotherTab).toHaveBeenCalledTimes(1);
    expect(mockSetFileInAnotherTab).toHaveBeenCalledWith({ filePath: 'mock-path', type: 'recent' });
  });

  it('should open the file once when it is double clicked from habit', () => {
    const { container } = render(
      <GridFileLocal {...handlers} file={mockFile} selectedId={null} setSelectedId={mockSetSelectedId} />,
    );
    const file = queryRequired(container, '.guide-lines');

    // what a browser sends for a double click
    fireEvent.click(file, { detail: 1 });
    fireEvent.click(file, { detail: 2 });
    fireEvent.doubleClick(file, { detail: 2 });
    expect(mockSetFileInAnotherTab).toHaveBeenCalledTimes(1);
  });

  it('should show the last folders of the path, with the full path as tooltip', () => {
    const { getByText, rerender } = render(
      <GridFileLocal
        {...handlers}
        file={{ ...mockFile, uuid: '/Users/me/Orders/2026-12/final.beam' }}
        selectedId={null}
        setSelectedId={mockSetSelectedId}
      />,
    );

    expect(getByText('…/Orders/2026-12')).toHaveAttribute('title', '/Users/me/Orders/2026-12/final.beam');

    rerender(
      <GridFileLocal
        {...handlers}
        file={{ ...mockFile, uuid: 'D:\\Jobs\\final.beam' }}
        selectedId={null}
        setSelectedId={mockSetSelectedId}
      />,
    );
    expect(getByText('D:\\Jobs')).toBeInTheDocument();
  });

  it('should render correctly if selected', () => {
    const { container } = render(
      <GridFileLocal {...handlers} file={mockFile} selectedId="mock-path" setSelectedId={mockSetSelectedId} />,
    );

    expect(container).toMatchSnapshot();
  });

  it('should be one button named by the file name', () => {
    const { getByRole } = render(
      <GridFileLocal {...handlers} file={mockFile} selectedId={null} setSelectedId={mockSetSelectedId} />,
    );
    const button = getByRole('button', { name: 'File name' });

    expect(button).toHaveAccessibleDescription('mock-path');
    fireEvent.click(button);
    expect(mockSetFileInAnotherTab).toHaveBeenCalledTimes(1);
  });

  it('should mark the card missing instead of opening a file that is gone', () => {
    mockExists.mockReturnValue(false);

    const { getByRole } = render(
      <GridFileLocal {...handlers} file={mockFile} selectedId={null} setSelectedId={mockSetSelectedId} />,
    );

    fireEvent.click(getByRole('button', { name: 'File name' }));
    expect(mockExists).toHaveBeenCalledWith('mock-path');
    expect(mockOnMissing).toHaveBeenCalledWith('mock-path');
    expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();
  });

  it('should open a file without a preview', () => {
    const { getByRole, getByText } = render(
      <GridFileLocal
        {...handlers}
        file={{ ...mockFile, status: 'no-preview', thumbnail_url: null }}
        selectedId={null}
        setSelectedId={mockSetSelectedId}
      />,
    );

    expect(getByText('Preview unavailable')).toBeInTheDocument();
    fireEvent.click(getByRole('button', { name: 'File name' }));
    expect(mockSetFileInAnotherTab).toHaveBeenCalledWith({ filePath: 'mock-path', type: 'recent' });
  });

  it.each([
    ['missing', 'File not found'],
    ['unavailable', 'File unavailable'],
  ] as const)('should show a %s file with a Remove button and not open it', (status, text) => {
    const { container, getByRole, getByText } = render(
      <GridFileLocal
        {...handlers}
        file={{ ...mockFile, status, thumbnail_url: null }}
        selectedId={null}
        setSelectedId={mockSetSelectedId}
      />,
    );

    expect(getByText(text)).toBeInTheDocument();
    expect(container.querySelector('.img-container')).toBeNull();
    fireEvent.click(getByText('File name'));
    expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();

    const remove = getByRole('button', { name: 'Remove from list' });

    expect(remove).toHaveAccessibleDescription('File name mock-path');
    fireEvent.click(remove);
    expect(mockOnRemove).toHaveBeenCalledWith('mock-path');
  });
});

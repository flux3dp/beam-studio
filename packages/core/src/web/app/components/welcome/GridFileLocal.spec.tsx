import React from 'react';

import { fireEvent, render } from '@testing-library/react';

const mockSetFileInAnotherTab = jest.fn();

jest.mock('@core/helpers/fileImportHelper', () => ({
  setFileInAnotherTab: mockSetFileInAnotherTab,
}));

// The wording of a date depends on the ICU data of the Node version: formatFileDate has its own spec
jest.mock('@core/helpers/formatFileDate', () => () => 'mock-date');

import GridFileLocal from './GridFileLocal';

const mockFile = {
  created_at: '2024-01-09T04:14:36.801586Z',
  last_modified_at: '2024-01-09T06:42:04.824942Z',
  name: 'File name',
  size: 5788,
  thumbnail_url: 'https://s3/url',
  uuid: 'mock-path',
  workarea: 'fhexa1',
};
const mockSetSelectedId = jest.fn();

describe('test GridFileLocal', () => {
  it('should render correctly', () => {
    const { container } = render(<GridFileLocal file={mockFile} selectedId={null} setSelectedId={mockSetSelectedId} />);

    expect(container).toMatchSnapshot();

    const file = container.querySelector('.guide-lines');

    fireEvent.click(file);
    expect(mockSetSelectedId).toHaveBeenCalledWith('mock-path');
    expect(mockSetFileInAnotherTab).toHaveBeenCalledTimes(1);
    expect(mockSetFileInAnotherTab).toHaveBeenCalledWith({ filePath: 'mock-path', type: 'recent' });
  });

  it('should open the file once when it is double clicked from habit', () => {
    mockSetFileInAnotherTab.mockClear();

    const { container } = render(<GridFileLocal file={mockFile} selectedId={null} setSelectedId={mockSetSelectedId} />);
    const file = container.querySelector('.guide-lines');

    // what a browser sends for a double click
    fireEvent.click(file, { detail: 1 });
    fireEvent.click(file, { detail: 2 });
    fireEvent.doubleClick(file, { detail: 2 });
    expect(mockSetFileInAnotherTab).toHaveBeenCalledTimes(1);
  });

  it('should show the last folders of the path, with the full path as tooltip', () => {
    const { getByText, rerender } = render(
      <GridFileLocal
        file={{ ...mockFile, uuid: '/Users/me/Orders/2026-12/final.beam' }}
        selectedId={null}
        setSelectedId={mockSetSelectedId}
      />,
    );

    expect(getByText('…/Orders/2026-12')).toHaveAttribute('title', '/Users/me/Orders/2026-12/final.beam');

    rerender(
      <GridFileLocal
        file={{ ...mockFile, uuid: 'D:\\Jobs\\final.beam' }}
        selectedId={null}
        setSelectedId={mockSetSelectedId}
      />,
    );
    expect(getByText('D:\\Jobs')).toBeInTheDocument();
  });

  it('should render correctly if selected', () => {
    const { container } = render(
      <GridFileLocal file={mockFile} selectedId="mock-path" setSelectedId={mockSetSelectedId} />,
    );

    expect(container).toMatchSnapshot();
  });
});

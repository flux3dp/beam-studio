import React from 'react';

import { render } from '@testing-library/react';

import FileName from './index';

const mockGetName = jest.fn();
const mockGetIsCloudFile = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  __esModule: true,
  default: {
    getName: () => mockGetName(),
    get isCloudFile() {
      return mockGetIsCloudFile();
    },
  },
}));

const mockOnTitleChange = jest.fn();
const mockOffTitleChange = jest.fn();

jest.mock('../contexts/TopBarController', () => ({
  offTitleChange: (...args) => mockOffTitleChange(...args),
  onTitleChange: (...args) => mockOnTitleChange(...args),
}));

describe('test FileName', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render correctly', () => {
    mockGetIsCloudFile.mockReturnValue(false);
    mockGetName.mockReturnValue('abc');

    const { container, rerender } = render(<FileName hasUnsavedChange />);

    expect(container).toMatchSnapshot();

    mockGetName.mockReturnValue(null);
    rerender(<FileName hasUnsavedChange={false} />);
    expect(container).toMatchSnapshot();

    mockGetName.mockReturnValue(null);
    rerender(<FileName hasUnsavedChange={false} isTitle />);
    expect(container).toMatchSnapshot();
  });

  it('should keep the unsaved mark outside the part that shortens', () => {
    mockGetIsCloudFile.mockReturnValue(false);
    mockGetName.mockReturnValue('a very long file name');

    const { container } = render(<FileName hasUnsavedChange />);
    const fileName = container.querySelector('.file-name');

    // the ellipsis is applied to .name; a mark inside it would be cut off with the name
    expect(fileName?.querySelector('.name')).toHaveTextContent(/^a very long file name$/);
    expect(fileName).toHaveTextContent(/^a very long file name\*$/);
  });

  it('should render correctly with cloud file', () => {
    mockGetIsCloudFile.mockReturnValue(true);
    mockGetName.mockReturnValue('abc');

    const { container, rerender } = render(<FileName hasUnsavedChange />);

    expect(container).toMatchSnapshot();

    mockGetName.mockReturnValue(null);
    rerender(<FileName hasUnsavedChange={false} />);
    expect(container).toMatchSnapshot();

    mockGetName.mockReturnValue(null);
    rerender(<FileName hasUnsavedChange={false} isTitle />);
    expect(container).toMatchSnapshot();
  });
});

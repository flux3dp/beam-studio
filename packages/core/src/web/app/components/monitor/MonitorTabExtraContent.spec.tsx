import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react';

import { ItemType, Mode } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';

import MonitorTabExtraContent from './MonitorTabExtraContent';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

const mockUseIsMobile = jest.fn();

jest.mock('@core/app/stores/screenStore', () => ({
  useIsMobile: () => mockUseIsMobile(),
}));

jest.mock(
  './DeleteFileModal',
  () =>
    ({ open, target }: any) =>
      open ? <div data-testid="delete-modal">{`${target.path}/${target.name}`}</div> : null,
);

const mockOnDownload = jest.fn();
const mockShowUploadDialog = jest.fn();
const mockContext = {
  currentPath: ['SD', 'test'],
  fileListRef: { current: null },
  highlightedItem: { name: 'test', type: ItemType.FILE },
  listedFiles: ['test', 'other'],
  mode: Mode.FILE,
  onDownload: mockOnDownload,
  showUploadDialog: mockShowUploadDialog,
};

const renderWith = (context: Record<string, unknown> = {}) =>
  render(
    <MonitorContext value={{ ...mockContext, ...context } as any}>
      <MonitorTabExtraContent />
    </MonitorContext>,
  );

const upload = () => screen.getByRole('button', { name: 'Upload task file (.fc)' });
const download = () => screen.getByRole('button', { name: 'Download' });
const del = () => screen.getByRole('button', { name: 'Delete from machine' });

describe('test MonitorTabExtraContent', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseIsMobile.mockReturnValue(false);
  });

  it('should render correctly', () => {
    const { container } = renderWith();

    expect(container).toMatchSnapshot();

    expect(mockShowUploadDialog).not.toHaveBeenCalled();
    fireEvent.click(upload());
    expect(mockShowUploadDialog).toHaveBeenCalledTimes(1);

    expect(mockOnDownload).not.toHaveBeenCalled();
    fireEvent.click(download());
    expect(mockOnDownload).toHaveBeenCalledTimes(1);
  });

  it('should render nothing when mode is not file', () => {
    const { container } = renderWith({ mode: Mode.CAMERA });

    expect(container).toBeEmptyDOMElement();
  });

  it('orders the actions Upload, Download, Delete with matching titles', () => {
    renderWith();

    const buttons = screen.getAllByRole('button');

    expect(buttons).toEqual([upload(), download(), del()]);
    buttons.forEach((button) => expect(button).toHaveAttribute('title', button.getAttribute('aria-label')));
  });

  it('disables everything at the root', () => {
    renderWith({ currentPath: [], highlightedItem: {}, listedFiles: [] });

    expect(upload()).toBeDisabled();
    expect(download()).toBeDisabled();
    expect(del()).toBeDisabled();

    fireEvent.click(upload());
    expect(mockShowUploadDialog).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing', {}],
    ['a folder', { name: 'test', type: ItemType.FOLDER }],
  ])('enables only Upload inside a directory when %s is selected', (_, highlightedItem) => {
    renderWith({ highlightedItem });

    expect(upload()).toBeEnabled();
    expect(download()).toBeDisabled();
    expect(del()).toBeDisabled();

    fireEvent.click(download());
    fireEvent.click(del());
    expect(mockOnDownload).not.toHaveBeenCalled();
    expect(screen.queryByTestId('delete-modal')).not.toBeInTheDocument();
  });

  it('enables all three when a listed file is selected', () => {
    renderWith();

    expect(upload()).toBeEnabled();
    expect(download()).toBeEnabled();
    expect(del()).toBeEnabled();
  });

  it('disables Download and Delete when the selected file is no longer listed', () => {
    renderWith({ listedFiles: ['other'] });

    expect(download()).toBeDisabled();
    expect(del()).toBeDisabled();
  });

  it('opens the delete confirm with the full machine path', () => {
    renderWith();

    expect(screen.queryByTestId('delete-modal')).not.toBeInTheDocument();
    fireEvent.click(del());
    expect(screen.getByTestId('delete-modal')).toHaveTextContent('SD/test/test');
  });

  it('uses 44 px touch targets on mobile', () => {
    mockUseIsMobile.mockReturnValue(true);
    renderWith();

    screen.getAllByRole('button').forEach((button) => expect(button).toHaveClass('mobile'));
  });
});

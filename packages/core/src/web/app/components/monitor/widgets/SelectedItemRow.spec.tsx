import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { ItemType } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';

import SelectedItemRow from './SelectedItemRow';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: any[]) => mockOpenMessage(...args) },
  MessageLevel: { ERROR: 2 },
}));

const mockOnSelectFile = jest.fn();
const mockOnSelectFolder = jest.fn();

const renderRow = (highlightedItem: Record<string, unknown>) =>
  render(
    <MonitorContext
      value={{ highlightedItem, onSelectFile: mockOnSelectFile, onSelectFolder: mockOnSelectFolder } as any}
    >
      <SelectedItemRow />
    </MonitorContext>,
  );

describe('SelectedItemRow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('shows a disabled Open with nothing selected', () => {
    renderRow({});

    expect(screen.getByRole('button', { name: 'Open' })).toBeDisabled();
  });

  it('opens the selected folder', () => {
    renderRow({ name: 'a-very-long-folder-name-that-is-not-cut', type: ItemType.FOLDER });

    expect(screen.getByText('a-very-long-folder-name-that-is-not-cut')).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Open' });

    expect(button).toHaveAttribute('aria-description', 'a-very-long-folder-name-that-is-not-cut');
    fireEvent.click(button);
    expect(mockOnSelectFolder).toHaveBeenCalledTimes(1);
    expect(mockOnSelectFolder).toHaveBeenCalledWith('a-very-long-folder-name-that-is-not-cut');
    expect(mockOnSelectFile).not.toHaveBeenCalled();
  });

  it('previews the selected file once, even on a double click', async () => {
    let resolve: () => void = () => {};

    mockOnSelectFile.mockReturnValue(new Promise<void>((r) => (resolve = r)));
    renderRow({ name: 'job.fc', type: ItemType.FILE });

    const button = screen.getByRole('button', { name: 'Preview' });

    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.doubleClick(button);
    expect(mockOnSelectFile).toHaveBeenCalledTimes(1);
    expect(mockOnSelectFile).toHaveBeenCalledWith('job.fc', undefined);
    await act(async () => resolve());
    expect(mockOpenMessage).not.toHaveBeenCalled();
  });

  it('shows a message when the preview cannot be read', async () => {
    mockOnSelectFile.mockRejectedValue(new Error('no info'));
    renderRow({ name: 'job.fc', type: ItemType.FILE });

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Preview' })));
    expect(mockOpenMessage).toHaveBeenCalledWith(
      expect.objectContaining({ content: "Couldn't open the file preview. Select the file and try again.", level: 2 }),
    );
  });
});

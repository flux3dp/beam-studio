import React from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { MonitorContext } from '@core/app/contexts/MonitorContext';

import DeleteFileModal from './DeleteFileModal';

jest.mock('@core/app/contexts/MonitorContext', () => ({
  MonitorContext: React.createContext(null),
}));

const mockOnDeleteFile = jest.fn();
const mockOnClose = jest.fn();
const mockOnAfterClose = jest.fn();

const target = { name: 'job.fc', path: 'SD/folder' };

const renderModal = (context: Record<string, unknown> = {}) =>
  render(
    <MonitorContext
      value={
        {
          currentPath: ['SD', 'folder'],
          listedFiles: ['job.fc'],
          onDeleteFile: mockOnDeleteFile,
          ...context,
        } as any
      }
    >
      <DeleteFileModal onAfterClose={mockOnAfterClose} onClose={mockOnClose} open target={target} />
    </MonitorContext>,
  );

// by text: the loading icon joins the accessible name while it animates
const deleteButton = () => screen.getByText('Delete', { selector: 'button span' }).closest('button')!;

describe('DeleteFileModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows the title, full path and warning, with Cancel focused', async () => {
    renderModal();

    expect(screen.getByText('Delete from machine')).toBeInTheDocument();
    expect(screen.getByText('SD/folder/job.fc')).toBeInTheDocument();
    expect(screen.getByText(/cannot be undone/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus());
  });

  it('Cancel closes without deleting', () => {
    renderModal();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
    expect(mockOnDeleteFile).not.toHaveBeenCalled();
  });

  it('confirm deletes once and closes', async () => {
    let resolve: () => void = () => {};

    mockOnDeleteFile.mockReturnValue(new Promise<void>((r) => (resolve = r)));
    renderModal();

    const button = deleteButton();

    fireEvent.click(button);
    fireEvent.click(button);
    expect(mockOnDeleteFile).toHaveBeenCalledTimes(1);
    expect(mockOnDeleteFile).toHaveBeenCalledWith('SD/folder', 'job.fc');

    await act(async () => resolve());
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('failure keeps the modal open with an error', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockOnDeleteFile.mockRejectedValue(new Error('refused'));
    renderModal();

    fireEvent.click(deleteButton());
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent("Couldn't delete the file from the machine."),
    );
    expect(mockOnClose).not.toHaveBeenCalled();
    expect(deleteButton()).toBeEnabled();
  });

  it('disables Delete once the file is no longer listed', () => {
    renderModal({ listedFiles: [] });

    expect(deleteButton()).toBeDisabled();
  });
});

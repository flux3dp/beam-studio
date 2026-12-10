import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { notifyJobHistoryChanged } from '@core/helpers/job-history/sync';

import ConfirmDelete from './ConfirmDelete';

describe('ConfirmDelete', () => {
  test('asks the question with Cancel focused; Cancel and Delete answer', async () => {
    const onDone = jest.fn();

    render(<ConfirmDelete describe={async () => 'Delete 7 finished jobs?'} onDone={onDone} />);

    expect(await screen.findByText('Delete 7 finished jobs?')).toBeInTheDocument();
    expect(screen.getByText('Their saved files will also be removed from this device.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDone).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDone).toHaveBeenLastCalledWith(true);
  });

  test('follows other tabs: a new count replaces the question, nothing left closes it', async () => {
    const onDone = jest.fn();
    const describe = jest.fn().mockResolvedValueOnce('Delete 7 finished jobs?');

    render(<ConfirmDelete describe={describe} onDone={onDone} />);
    await screen.findByText('Delete 7 finished jobs?');

    describe.mockResolvedValueOnce('Delete 6 finished jobs?');
    await act(async () => notifyJobHistoryChanged());
    expect(screen.getByText('Delete 6 finished jobs?')).toBeInTheDocument();

    describe.mockResolvedValueOnce(null);
    await act(async () => notifyJobHistoryChanged());
    expect(onDone).toHaveBeenCalledWith(false);
  });
});

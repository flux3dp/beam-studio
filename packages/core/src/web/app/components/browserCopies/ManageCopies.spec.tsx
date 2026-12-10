import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

const mockAddDialogComponent = jest.fn();
const mockPopDialogById = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: unknown[]) => mockAddDialogComponent(...args),
  isIdExist: () => false,
  popDialogById: (...args: unknown[]) => mockPopDialogById(...args),
}));

const mockTurnOffAndClear = jest.fn();

jest.mock('@core/helpers/browserCopies/service', () => ({
  ensureBrowserCopiesLoaded: jest.fn(),
  turnOffAndClear: () => mockTurnOffAndClear(),
}));

const mockOpenBrowserCopy = jest.fn();

jest.mock('@core/helpers/browserCopies/openCopy', () => ({
  openBrowserCopy: (...args: unknown[]) => mockOpenBrowserCopy(...args),
}));
jest.mock('./CopiesList', () => ({ onOpen }: { onOpen: (request: unknown) => void }) => (
  <button onClick={() => onOpen({ id: 'd1', kind: 'draft' })} type="button">
    mock-copies-list
  </button>
));
jest.mock('./RetentionChoice', () => () => <div data-testid="retention-choice" />);

import { MiB } from '@core/helpers/browserCopies/constants';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import type { DraftMeta, RecentMeta } from '@core/helpers/browserCopies/types';

import ManageCopies from './ManageCopies';
import { showManageCopies } from './showManageCopies';

const recent = (id: string, byteCount: number) => ({ byteCount, id, thumbnailBytes: 0 }) as RecentMeta;

describe('ManageCopies', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useBrowserCopiesStore.setState({
      drafts: [{ byteCount: 2 * MiB, id: 'd1' } as DraftMeta],
      recents: [recent('r1', 4 * MiB), recent('r2', 4 * MiB), recent('r3', 2 * MiB)],
      retention: 'keep',
      status: 'ready',
    });
  });

  it('sums up what this browser keeps', () => {
    render(<ManageCopies onClose={jest.fn()} />);

    expect(screen.getByTestId('copies-summary')).toHaveTextContent('3 recent copies · 1 draft · 12 MiB / 100 MiB');
    // on Welcome the list is beside it already
    expect(screen.queryByRole('button', { name: 'mock-copies-list' })).toBeNull();
  });

  it('asks before turning off and clearing (Cancel first), then clears', async () => {
    mockTurnOffAndClear.mockResolvedValue(true);
    render(<ManageCopies onClose={jest.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Turn off and clear' }));

    const [{ buttons, caption, message }] = mockPopUp.mock.calls[0];

    expect(caption).toBe('Turn off and clear browser copies?');
    expect(message).toBe('All drafts and recent copies in this browser profile will be removed.');
    expect(buttons[1]).toMatchObject({ autoFocus: true, isDismiss: true, label: 'Cancel' });
    expect(mockTurnOffAndClear).not.toHaveBeenCalled();

    buttons[1].onClick();
    expect(mockTurnOffAndClear).not.toHaveBeenCalled();

    await act(async () => buttons[0].onClick());
    expect(mockTurnOffAndClear).toHaveBeenCalledTimes(1);
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });

  it('keeps Retry on screen when clearing fails', async () => {
    mockTurnOffAndClear.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<ManageCopies onClose={jest.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Turn off and clear' }));
    await act(async () => mockPopUp.mock.calls[0][0].buttons[0].onClick());

    const retry = mockPopUp.mock.calls[1][0];

    expect(retry.caption).toBe("Couldn't clear copies. Try again.");
    await act(async () => retry.buttons[0].onClick());
    expect(mockTurnOffAndClear).toHaveBeenCalledTimes(2);
  });

  it('shows the opt-in explanation while retention is off', () => {
    useBrowserCopiesStore.setState({ retention: 'skip' });
    render(<ManageCopies onClose={jest.fn()} />);

    expect(screen.getByTestId('retention-choice')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn off and clear' })).toBeNull();
  });

  it('in the editor lists the copies; opening one closes the manager first', () => {
    showManageCopies({ inEditor: true });

    const [[id, element]] = mockAddDialogComponent.mock.calls;

    expect(id).toBe('browser-copies-manager');
    render(element);
    fireEvent.click(screen.getByRole('button', { name: 'mock-copies-list' }));

    expect(mockPopDialogById).toHaveBeenCalledWith('browser-copies-manager');
    expect(mockOpenBrowserCopy).toHaveBeenCalledWith({ id: 'd1', kind: 'draft' });
    expect(mockPopDialogById.mock.invocationCallOrder[0]).toBeLessThan(mockOpenBrowserCopy.mock.invocationCallOrder[0]);
  });
});

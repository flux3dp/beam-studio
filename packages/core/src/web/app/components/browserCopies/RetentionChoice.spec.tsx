import React from 'react';

import { fireEvent, render, waitFor } from '@testing-library/react';

const mockChooseRetention = jest.fn();

jest.mock('@core/helpers/browserCopies/service', () => ({
  chooseRetention: (...args: unknown[]) => mockChooseRetention(...args),
}));

import RecoverySuggestion from './RecoverySuggestion';
import RetentionChoice from './RetentionChoice';

describe('RetentionChoice', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChooseRetention.mockResolvedValue(true);
  });

  it('discloses who can open the copies before anything is kept', () => {
    const { container, getByRole } = render(<RetentionChoice />);

    expect(getByRole('region', { name: 'Keep projects on this browser?' })).toBeInTheDocument();
    expect(container).toHaveTextContent(
      'Anyone using this browser profile can open these copies. Clearing site data removes them.',
    );
    expect(container).toMatchSnapshot();
  });

  it('keeps copies, or remembers only the skip', async () => {
    const { getByRole } = render(<RetentionChoice />);

    fireEvent.click(getByRole('button', { name: 'Keep copies here' }));
    await waitFor(() => expect(mockChooseRetention).toHaveBeenLastCalledWith('keep'));
    await waitFor(() => expect(getByRole('button', { name: 'Skip on this browser' })).toBeEnabled());

    fireEvent.click(getByRole('button', { name: 'Skip on this browser' }));
    await waitFor(() => expect(mockChooseRetention).toHaveBeenLastCalledWith('skip'));
  });

  it('only offers the way back in once skipped', () => {
    const { queryByRole } = render(<RetentionChoice showSkip={false} />);

    expect(queryByRole('button', { name: 'Skip on this browser' })).toBeNull();
    expect(queryByRole('button', { name: 'Keep copies here' })).not.toBeNull();
  });
});

describe('RecoverySuggestion', () => {
  const draft = {
    byteCount: 4,
    digest: 'x',
    id: 'd1',
    name: null,
    parentRecentId: null,
    revision: 2,
    updatedAt: new Date('2026-12-10T14:32:00+08:00').getTime(),
    workarea: 'fbm1',
  };

  it('names the draft (Untitled), its time and work area, with Restore and Later; Esc is Later', () => {
    const onLater = jest.fn();
    const onRestore = jest.fn();
    const { getByRole } = render(<RecoverySuggestion draft={draft} onLater={onLater} onRestore={onRestore} />);
    const region = getByRole('region', { name: 'Recover a draft' });

    expect(getByRole('status')).toHaveTextContent(/^Untitled · .*2:32 PM · beamo$/);

    fireEvent.click(getByRole('button', { name: 'Restore' }));
    expect(onRestore).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(region, { key: 'Escape' });
    fireEvent.click(getByRole('button', { name: 'Later' }));
    expect(onLater).toHaveBeenCalledTimes(2);
  });
});

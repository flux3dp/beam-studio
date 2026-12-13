import React from 'react';

import { act, render, screen } from '@testing-library/react';

import TabMyCloud from './TabMyCloud';

const mockList = jest.fn();

jest.mock('@core/helpers/api/cloudFile', () => ({ list: () => mockList() }));
jest.mock('@core/app/actions/dialog-caller', () => ({ showLoginDialog: jest.fn() }));
jest.mock('@core/app/components/dialogs/myCloud/FreeFileQuota', () => () => null);
jest.mock(
  '@core/app/components/dialogs/myCloud/GridFile',
  () =>
    ({ file }: { file: { name: string } }) =>
      file.name,
);
jest.mock('@core/app/components/welcome/GridPlaceholder', () => () => null);

const listing = (name: string) => ({ data: [{ name, uuid: name }], res: true });

describe('TabMyCloud account changes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('discards the previous list immediately on account change and keeps it for same-account updates', async () => {
    mockList.mockResolvedValueOnce(listing('private-A')).mockResolvedValueOnce(listing('private-B'));

    const { rerender } = render(<TabMyCloud user={{ email: 'a@example.com' }} />);

    expect(await screen.findByText('private-A')).toBeInTheDocument();
    rerender(<TabMyCloud user={{ email: 'a@example.com', info: {} }} />);
    expect(mockList).toHaveBeenCalledTimes(1);
    rerender(<TabMyCloud user={{ email: 'b@example.com' }} />);
    expect(screen.queryByText('private-A')).toBeNull();
    expect(await screen.findByText('private-B')).toBeInTheDocument();
  });

  it('ignores a late response from the previous account', async () => {
    let finish!: (value: ReturnType<typeof listing>) => void;

    mockList
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      )
      .mockResolvedValueOnce(listing('private-B'));

    const { rerender } = render(<TabMyCloud user={{ email: 'a@example.com' }} />);

    rerender(<TabMyCloud user={{ email: 'b@example.com' }} />);
    expect(await screen.findByText('private-B')).toBeInTheDocument();
    await act(async () => finish(listing('private-A')));
    expect(screen.queryByText('private-A')).toBeNull();
    expect(screen.getByText('private-B')).toBeInTheDocument();
  });
});

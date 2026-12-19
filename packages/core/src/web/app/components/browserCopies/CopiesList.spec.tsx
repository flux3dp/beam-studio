import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: unknown[]) => mockPopUp(...args) }));

const mockDiscardDraft = jest.fn();
const mockRemoveRecent = jest.fn();
const mockReadThumbnail = jest.fn();

jest.mock('@core/helpers/browserCopies/service', () => ({
  discardDraft: (...args: unknown[]) => mockDiscardDraft(...args),
  readThumbnail: (...args: unknown[]) => mockReadThumbnail(...args),
  removeRecent: (...args: unknown[]) => mockRemoveRecent(...args),
}));

import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import type { DraftMeta, RecentMeta } from '@core/helpers/browserCopies/types';

import CopiesList from './CopiesList';

const draft = (id: string, overrides: Partial<DraftMeta> = {}): DraftMeta => ({
  byteCount: 4,
  digest: 'x',
  id,
  name: null,
  parentRecentId: null,
  revision: 1,
  updatedAt: Date.now(),
  workarea: 'fbm1',
  ...overrides,
});

const recent = (id: string, overrides: Partial<RecentMeta> = {}): RecentMeta => ({
  byteCount: 4,
  digest: 'x',
  id,
  lastUsedAt: Date.now(),
  name: 'Tags',
  revision: 2,
  savedAt: Date.now(),
  thumbnailBytes: 0,
  workarea: 'fbb2',
  ...overrides,
});

describe('CopiesList', () => {
  const onOpen = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockReadThumbnail.mockImplementation(async (id: string) => (id === 'r1' ? 'data:image/png;base64,AA' : null));
    mockDiscardDraft.mockImplementation(async (id: string) => {
      useBrowserCopiesStore.setState(({ drafts }) => ({ drafts: drafts.filter((d) => d.id !== id) }));
    });
    useBrowserCopiesStore.setState({
      drafts: [draft('d1'), draft('d2', { name: 'Coaster' })],
      recents: [recent('r1'), recent('r2', { workarea: 'fbm1' })],
    });
  });

  it('lists drafts and recent copies apart, with no path, and previews read after the list', async () => {
    const { container, getAllByRole, getByRole } = render(<CopiesList onOpen={onOpen} />);

    expect(getByRole('region', { name: 'Drafts' })).toHaveTextContent('Untitled');
    expect(getByRole('region', { name: 'Recent copies' })).toHaveTextContent('Tags.beam');
    expect(getByRole('region', { name: 'Recent copies' })).toHaveTextContent('Beambox II');
    expect(getAllByRole('button', { name: 'Restore' })).toHaveLength(2);
    expect(getAllByRole('button', { name: 'Open copy' })).toHaveLength(2);

    await waitFor(() => expect(container.querySelector('img')).toHaveAttribute('src', 'data:image/png;base64,AA'));
    expect(mockReadThumbnail).toHaveBeenCalledWith('r2');
    // the copy without a preview keeps the file glyph
    expect(container.querySelector('[data-testid="copy-row-r2"] .anticon-file')).not.toBeNull();
  });

  it('hands the record id and revision to the opener', () => {
    const { getAllByRole } = render(<CopiesList onOpen={onOpen} />);

    fireEvent.click(getAllByRole('button', { name: 'Restore' })[0]);
    expect(onOpen).toHaveBeenLastCalledWith({ id: 'd1', kind: 'draft', revision: 1 });

    fireEvent.click(getAllByRole('button', { name: 'Open copy' })[1]);
    expect(onOpen).toHaveBeenLastCalledWith({ id: 'r2', kind: 'recent', revision: 2 });
  });

  it('asks before discarding a draft, Cancel first, showing its last time', async () => {
    const { getAllByRole, getByTestId } = render(<CopiesList onOpen={onOpen} />);

    fireEvent.click(getAllByRole('button', { name: 'Discard' })[0]);

    const [{ buttons, caption, message }] = mockPopUp.mock.calls[0];

    expect(caption).toBe('Discard draft “Untitled”?');
    expect(message).toMatch(/^Last draft kept at /);
    expect(buttons[1]).toMatchObject({ autoFocus: true, isDismiss: true, label: 'Cancel' });
    expect(mockDiscardDraft).not.toHaveBeenCalled();

    await act(async () => buttons[0].onClick());

    expect(mockDiscardDraft).toHaveBeenCalledWith('d1');
    // focus moves to the row that took its place
    await waitFor(() => expect(getByTestId('copy-row-d2').querySelector('button')).toHaveFocus());
  });

  it('hides only the selected history entry and leaves its stored copy intact', async () => {
    const onHide = jest.fn();
    const visible = useBrowserCopiesStore.getState().recents;
    const { findByRole, getByTestId } = render(<CopiesList history={{ onHide, visible }} onOpen={onOpen} />);

    fireEvent.contextMenu(getByTestId('copy-row-r2'));
    fireEvent.click(await findByRole('menuitem', { name: /Remove from Recent Files/ }));
    expect(onHide).toHaveBeenCalledWith(visible[1]);
    expect(mockRemoveRecent).not.toHaveBeenCalled();
    expect(mockDiscardDraft).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('shows only browser metadata for web copies', async () => {
    const visible = useBrowserCopiesStore.getState().recents;
    const { findByRole, getByTestId } = render(<CopiesList history={{ onHide: jest.fn(), visible }} onOpen={onOpen} />);

    fireEvent.contextMenu(getByTestId('copy-row-r1'));
    fireEvent.click(await findByRole('menuitem', { name: /File info/ }));

    const dialog = await findByRole('dialog');

    expect(dialog).toHaveTextContent('Tags.beam');
    expect(dialog).toHaveTextContent('Beambox II');
    expect(dialog).toHaveTextContent('4 B');
    expect(dialog).toHaveTextContent('Last used');
    expect(dialog).not.toHaveTextContent('File path');
  });

  it('asks before removing a recent copy', async () => {
    const { getAllByRole } = render(<CopiesList onOpen={onOpen} />);

    fireEvent.click(getAllByRole('button', { name: 'Remove' })[1]);
    expect(mockPopUp.mock.calls[0][0].caption).toBe('Remove copy “Tags.beam”?');

    await act(async () => mockPopUp.mock.calls[0][0].buttons[0].onClick());
    expect(mockRemoveRecent).toHaveBeenCalledWith('r2');
  });
});

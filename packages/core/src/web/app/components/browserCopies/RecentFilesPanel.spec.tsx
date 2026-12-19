import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

const mockEnsureLoaded = jest.fn();
const mockLoadBrowserCopies = jest.fn();
const mockDismissSuggestion = jest.fn();

jest.mock('@core/helpers/browserCopies/service', () => ({
  dismissSuggestion: () => mockDismissSuggestion(),
  ensureBrowserCopiesLoaded: () => mockEnsureLoaded(),
  loadBrowserCopies: () => mockLoadBrowserCopies(),
}));

const mockSetFileInAnotherTab = jest.fn();

jest.mock('@core/helpers/fileImportHelper', () => ({
  setFileInAnotherTab: (...args: unknown[]) => mockSetFileInAnotherTab(...args),
}));

const mockShowManageCopies = jest.fn();

jest.mock('./showManageCopies', () => ({ showManageCopies: (...args: unknown[]) => mockShowManageCopies(...args) }));
jest.mock('./RetentionChoice', () => ({ showSkip = true }: { showSkip?: boolean }) => (
  <div data-show-skip={String(showSkip)} data-testid="retention-choice" />
));
jest.mock(
  './CopiesList',
  () =>
    ({
      history,
      onOpen,
    }: {
      history: { onHide: (file: RecentMeta) => void; visible: RecentMeta[] };
      onOpen: (request: unknown) => void;
    }) => (
      <>
        {history.visible.map((file) => (
          <button key={file.id} onClick={() => history.onHide(file)} type="button">
            Hide {file.id}
          </button>
        ))}
        <button onClick={() => onOpen({ id: 'r1', kind: 'recent', revision: 2 })} type="button">
          mock-copies-list
        </button>
      </>
    ),
);
jest.mock('@core/helpers/browserCopies/liveDrafts', () => ({ readSessionHint: () => null }));

import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import type { DraftMeta, RecentMeta } from '@core/helpers/browserCopies/types';

import RecentFilesPanel from './RecentFilesPanel';
import WelcomeNotice from './WelcomeNotice';

const draft = (id: string, updatedAt: number) =>
  ({ id, name: null, parentRecentId: null, revision: 4, updatedAt, workarea: 'fbm1' }) as DraftMeta;

describe('RecentFilesPanel (web Welcome)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('loads once and tells loading apart from an empty list', () => {
    const { container, rerender } = render(<RecentFilesPanel />);

    expect(mockEnsureLoaded).toHaveBeenCalledTimes(1);
    expect(container).toHaveTextContent('Loading browser copies…');

    useBrowserCopiesStore.setState({ retention: 'keep', status: 'ready' });
    rerender(<RecentFilesPanel />);
    expect(container).toHaveTextContent('No drafts or recent copies yet.');
  });

  it('explains blocked storage and offers Retry after a read error', () => {
    useBrowserCopiesStore.setState({ status: 'unavailable' });

    const { container, getByRole, rerender } = render(<RecentFilesPanel />);

    expect(container).toHaveTextContent('Browser storage is unavailable. Save a file to keep your work.');

    useBrowserCopiesStore.setState({ status: 'error' });
    rerender(<RecentFilesPanel />);
    fireEvent.click(getByRole('button', { name: 'Retry' }));
    expect(mockLoadBrowserCopies).toHaveBeenCalled();
  });

  it('shows the choice while undecided, and the way back in once skipped', () => {
    useBrowserCopiesStore.setState({ retention: null, status: 'ready' });

    const { container, getByTestId, queryByRole, rerender } = render(<RecentFilesPanel />);

    expect(getByTestId('retention-choice')).toHaveAttribute('data-show-skip', 'true');
    expect(queryByRole('button', { name: 'Manage copies' })).toBeNull();

    useBrowserCopiesStore.setState({ retention: 'skip' });
    rerender(<RecentFilesPanel />);
    expect(container).toHaveTextContent('Browser copies are off.');
    expect(getByTestId('retention-choice')).toHaveAttribute('data-show-skip', 'false');
  });

  it('keeps hidden copies available through Manage and restores reused entries', () => {
    const copy = { id: 'r1', lastUsedAt: 12 } as RecentMeta;

    useBrowserCopiesStore.setState({ drafts: [], recents: [copy], retention: 'keep', status: 'ready' });

    const first = render(<RecentFilesPanel />);

    fireEvent.click(first.getByText('Hide r1'));
    first.unmount();

    const { getByText, queryByText } = render(<RecentFilesPanel />);

    expect(queryByText('Hide r1')).toBeNull();
    fireEvent.click(getByText('Manage copies'));
    expect(mockShowManageCopies).toHaveBeenCalledWith(expect.objectContaining({ onWelcomeOpen: expect.any(Function) }));
    act(() => useBrowserCopiesStore.setState({ recents: [{ ...copy, lastUsedAt: 13 }] }));
    expect(getByText('Hide r1')).toBeInTheDocument();
    localStorage.removeItem('beam-studio-hidden-recent-copies');
  });

  it('opens a copy in the editor by handing over only its record, and manages copies in place', () => {
    useBrowserCopiesStore.setState({ drafts: [draft('d1', 1)], retention: 'keep', status: 'ready' });

    const { getByRole } = render(<RecentFilesPanel />);

    fireEvent.click(getByRole('button', { name: 'mock-copies-list' }));
    expect(mockSetFileInAnotherTab).toHaveBeenCalledWith({
      id: 'r1',
      kind: 'recent',
      revision: 2,
      type: 'browser-copy',
    });

    fireEvent.click(getByRole('button', { name: 'Manage copies' }));
    expect(mockShowManageCopies).toHaveBeenCalledWith({ onClosed: expect.any(Function) });
  });
});

describe('WelcomeNotice', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows nothing until the copies are read', () => {
    const { container } = render(<WelcomeNotice />);

    expect(container).toBeEmptyDOMElement();
    expect(mockEnsureLoaded).toHaveBeenCalled();
  });

  it('asks above Start on the first visit, unless Recent Files is already explaining it', () => {
    useBrowserCopiesStore.setState({ retention: null, status: 'ready' });

    const { queryByTestId, rerender } = render(<WelcomeNotice />);

    expect(queryByTestId('retention-choice')).not.toBeNull();

    rerender(<WelcomeNotice isRecentFilesOpen />);
    expect(queryByTestId('retention-choice')).toBeNull();
  });

  it('offers the newest draft no live editor is writing; Restore hands it to the editor, Later hides it', () => {
    useBrowserCopiesStore.setState({
      drafts: [draft('live', 3), draft('newest-free', 2), draft('older', 1)],
      liveDraftIds: ['live'],
      retention: 'keep',
      status: 'ready',
    });

    const { getByRole, queryByRole, rerender } = render(<WelcomeNotice />);

    fireEvent.click(getByRole('button', { name: 'Restore' }));
    expect(mockSetFileInAnotherTab).toHaveBeenCalledWith({
      id: 'newest-free',
      kind: 'draft',
      revision: 4,
      type: 'browser-copy',
    });

    fireEvent.click(getByRole('button', { name: 'Later' }));
    expect(mockDismissSuggestion).toHaveBeenCalled();

    useBrowserCopiesStore.setState({ suggestionDismissed: true });
    rerender(<WelcomeNotice />);
    expect(queryByRole('region', { name: 'Recover a draft' })).toBeNull();
  });
});

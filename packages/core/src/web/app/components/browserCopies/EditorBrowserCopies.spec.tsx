import React from 'react';

import { act, fireEvent, render, waitFor } from '@testing-library/react';

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockInitDraftWriter = jest.fn();

jest.mock('@core/helpers/browserCopies/draftWriter', () => ({ initDraftWriter: () => mockInitDraftWriter() }));

const mockLoadBrowserCopies = jest.fn();
const mockDismissSuggestion = jest.fn();

jest.mock('@core/helpers/browserCopies/service', () => ({
  dismissSuggestion: () => mockDismissSuggestion(),
  loadBrowserCopies: () => mockLoadBrowserCopies(),
}));

const mockOpenBrowserCopy = jest.fn();

jest.mock('@core/helpers/browserCopies/openCopy', () => ({
  openBrowserCopy: (...args: unknown[]) => mockOpenBrowserCopy(...args),
}));

const mockReadSessionHint = jest.fn();

jest.mock('@core/helpers/browserCopies/liveDrafts', () => ({ readSessionHint: () => mockReadSessionHint() }));

const mockSaveFile = jest.fn();

jest.mock('@core/helpers/file/export/handlers/save', () => ({ saveFile: () => mockSaveFile() }));

const mockShowManageCopies = jest.fn();

jest.mock('./showManageCopies', () => ({ showManageCopies: (...args: unknown[]) => mockShowManageCopies(...args) }));
jest.mock('./RetentionChoice', () => () => <div data-testid="retention-choice" />);

const mockFile = { isCloudFile: false };

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  get isCloudFile() {
    return mockFile.isCloudFile;
  },
}));

import { markFreshDocument, retireFreshDocument } from '@core/app/svgedit/freshDocumentStore';
import { useBrowserCopiesStore } from '@core/helpers/browserCopies/store';
import type { DraftMeta } from '@core/helpers/browserCopies/types';

import EditorBrowserCopies from './EditorBrowserCopies';

const draft = (id: string, updatedAt: number) =>
  ({ id, name: 'Coaster', parentRecentId: null, revision: 5, updatedAt, workarea: 'fbm1' }) as DraftMeta;

describe('EditorBrowserCopies', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(true);
    mockFile.isCloudFile = false;
    mockReadSessionHint.mockReturnValue(null);
    window.importingFile = undefined;
    markFreshDocument();
    mockLoadBrowserCopies.mockImplementation(async () => {
      useBrowserCopiesStore.setState({
        drafts: [draft('newer', 2), draft('mine', 1)],
        retention: 'keep',
        status: 'ready',
      });
    });
  });

  it('renders nothing and starts no writer in the desktop app', () => {
    mockIsWeb.mockReturnValue(false);

    const { container } = render(<EditorBrowserCopies />);

    expect(container).toBeEmptyDOMElement();
    expect(mockInitDraftWriter).not.toHaveBeenCalled();
  });

  it('on a direct reload offers this tab’s own draft above the untouched canvas', async () => {
    mockReadSessionHint.mockReturnValue('mine');

    const { findByRole, getByRole } = render(<EditorBrowserCopies />);

    expect(mockInitDraftWriter).toHaveBeenCalledTimes(1);
    expect(await findByRole('region', { name: 'Recover a draft' })).toHaveTextContent('Coaster');

    fireEvent.click(getByRole('button', { name: 'Restore' }));
    expect(mockOpenBrowserCopy).toHaveBeenCalledWith({ id: 'mine', kind: 'draft', revision: 5 });

    fireEvent.click(getByRole('button', { name: 'Later' }));
    expect(mockDismissSuggestion).toHaveBeenCalled();
  });

  it('hides the offer once editing starts', async () => {
    const { findByRole, queryByRole } = render(<EditorBrowserCopies />);

    await findByRole('region', { name: 'Recover a draft' });
    act(() => retireFreshDocument());
    expect(queryByRole('region', { name: 'Recover a draft' })).toBeNull();
  });

  it('lets an explicit file handoff win over any offer', async () => {
    window.importingFile = { data: new File([], 'a.beam'), type: 'normal' };

    const { queryByRole } = render(<EditorBrowserCopies />);

    await waitFor(() => expect(mockLoadBrowserCopies).toHaveBeenCalled());
    await act(async () => {});
    expect(queryByRole('region', { name: 'Recover a draft' })).toBeNull();
  });

  it('asks an undecided user at the first committed change', async () => {
    mockLoadBrowserCopies.mockImplementation(async () => {
      useBrowserCopiesStore.setState({ retention: null, status: 'ready' });
    });

    const { findByTestId, queryByTestId } = render(<EditorBrowserCopies />);

    await waitFor(() => expect(mockLoadBrowserCopies).toHaveBeenCalled());
    expect(queryByTestId('retention-choice')).toBeNull();
    expect(queryByTestId('editor-browser-copies')).not.toHaveClass('choosing');

    act(() => useBrowserCopiesStore.setState({ askRetention: true }));
    expect(await findByTestId('retention-choice')).toBeInTheDocument();
    expect(queryByTestId('editor-browser-copies')).toHaveClass('choosing');

    act(() => useBrowserCopiesStore.setState({ retention: 'skip' }));
    expect(queryByTestId('editor-browser-copies')).not.toHaveClass('choosing');
  });

  it('shows the kept time, which opens the manager in place', async () => {
    const { findByTestId } = render(<EditorBrowserCopies />);

    act(() =>
      useBrowserCopiesStore.setState({
        isDocumentDirty: true,
        lastKeptAt: new Date('2026-12-10T14:32:00+08:00').getTime(),
        writeState: 'kept',
      }),
    );

    const chip = await findByTestId('draft-status');

    expect(chip).toHaveTextContent(/^Draft kept at .*2:32 PM$/);
    fireEvent.click(chip);
    expect(mockShowManageCopies).toHaveBeenCalledWith({ inEditor: true, onClosed: expect.any(Function) });
  });

  it('announces a failure once and keeps Save a file at hand', async () => {
    const { findByRole, getAllByRole } = render(<EditorBrowserCopies />);

    act(() => useBrowserCopiesStore.setState({ isDocumentDirty: true, writeState: 'quota' }));

    fireEvent.click(await findByRole('button', { name: 'Save a file' }));
    expect(mockSaveFile).toHaveBeenCalled();
    expect(getAllByRole('status').some((node) => node.textContent?.startsWith('Storage is full.'))).toBe(true);
  });

  it('explains why a cloud document has no draft', async () => {
    mockFile.isCloudFile = true;

    const { findByTestId } = render(<EditorBrowserCopies />);

    await waitFor(() => expect(mockLoadBrowserCopies).toHaveBeenCalled());
    act(() => useBrowserCopiesStore.setState({ isDocumentDirty: true }));
    expect(await findByTestId('draft-status')).toHaveTextContent('This cloud project uses My Cloud.');
  });
});

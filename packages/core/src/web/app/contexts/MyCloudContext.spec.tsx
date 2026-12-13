import React, { use } from 'react';
import type { ReactNode } from 'react';

import { act, renderHook, waitFor } from '@testing-library/react';

import cloudFile from '@core/helpers/api/cloudFile';
import type { IFile } from '@core/interfaces/IMyCloud';

import { MyCloudContext, MyCloudProvider } from './MyCloudContext';

jest.mock('@core/helpers/api/cloudFile', () => ({
  deleteFile: jest.fn(),
  duplicateFile: jest.fn(),
  list: jest.fn(),
  openFile: jest.fn(),
  openFileInAnotherTab: jest.fn(),
  renameFile: jest.fn(),
}));

const makeFile = (uuid: string, date: string): IFile => ({
  created_at: date,
  last_modified_at: date,
  name: uuid,
  size: 123,
  thumbnail_url: null,
  uuid,
  workarea: null,
});

const old = makeFile('A', '2024-01-01');
const recent = makeFile('B', '2024-06-23');
const duplicate = makeFile('C', '2025-01-05');

const list = jest.mocked(cloudFile.list);
const onClose = jest.fn();

const mount = (fromWelcomePage = false) =>
  renderHook(() => use(MyCloudContext), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MyCloudProvider fromWelcomePage={fromWelcomePage} onClose={onClose}>
        {children}
      </MyCloudProvider>
    ),
  });

function deferred<T>() {
  let resolve: (value: T) => void = () => {
    throw new Error('Promise was not initialized');
  };
  const promise = new Promise<T>((done) => {
    resolve = done;
  });

  return { promise, resolve };
}

const pendingList = () => deferred<Awaited<ReturnType<typeof cloudFile.list>>>();

beforeEach(() => {
  jest.resetAllMocks();
  list.mockResolvedValue({ data: [old, recent], res: true });
});

it('applies the current sort order when the initial response arrives, without mutating the response', async () => {
  const initial = pendingList();
  const data = [recent, old];

  list.mockReturnValueOnce(initial.promise);

  const { result } = mount(true);

  act(() => result.current.setSortBy('a2z'));
  await act(async () => initial.resolve({ data, res: true }));

  expect(result.current.files).toEqual([old, recent]);
  act(() => result.current.setSortBy('z2a'));
  expect(result.current.files).toEqual([recent, old]);
  act(() => result.current.setSortBy('old'));
  expect(result.current.files).toEqual([old, recent]);
  expect(data).toEqual([recent, old]);
  expect(list).toHaveBeenCalledTimes(1);
});

it('ignores a stale list after Duplicate selects the new file', async () => {
  const { result } = mount();
  const stale = pendingList();

  await waitFor(() => expect(result.current.files).toHaveLength(2));
  list.mockReturnValueOnce(stale.promise).mockResolvedValueOnce({ data: [old, recent, duplicate], res: true });
  jest.mocked(cloudFile.duplicateFile).mockResolvedValue({ data: { new_file: duplicate.uuid }, res: true });
  act(() => {
    void result.current.refresh();
  });
  await act(async () => result.current.fileOperation.duplicate(old));
  await act(async () => stale.resolve({ data: [old, recent], res: true }));

  expect(result.current.files).toEqual([duplicate, recent, old]);
  expect(result.current.editingId).toBe(duplicate.uuid);
  expect(result.current.selectedId).toBe(duplicate.uuid);
});

it('ignores stale failure and close results after a successful retry', async () => {
  const initial = pendingList();

  list.mockReturnValueOnce(initial.promise);

  const { result } = mount();

  await act(async () => result.current.refresh());
  await act(async () => initial.resolve({ data: null, res: false, shouldCloseModal: true }));

  expect(onClose).not.toHaveBeenCalled();
  expect(result.current.isLoadFailed).toBe(false);
  expect(result.current.files).toEqual([recent, old]);
});

it('keeps the current list and sort order when a refresh fails', async () => {
  const { result } = mount();
  const stale = pendingList();

  await waitFor(() => expect(result.current.files).toHaveLength(2));
  list.mockReturnValueOnce(stale.promise);
  act(() => {
    void result.current.refresh();
  });
  act(() => result.current.setSortBy('old'));
  await act(async () => stale.resolve({ data: null, res: false }));

  expect(result.current.files).toEqual([old, recent]);
  expect(list).toHaveBeenLastCalledWith({ silent: false });
});

it('renames by ID without losing newer rows or cancelling a different edit', async () => {
  const { result } = mount();
  const rename = deferred<Awaited<ReturnType<typeof cloudFile.renameFile>>>();
  const source = { ...old };

  await waitFor(() => expect(result.current.files).toHaveLength(2));
  jest.mocked(cloudFile.renameFile).mockReturnValueOnce(rename.promise);
  act(() => result.current.setEditingId(old.uuid));
  act(() => {
    void result.current.fileOperation.rename(source, 'D');
  });
  list.mockResolvedValueOnce({ data: [old, recent, duplicate], res: true });
  await act(async () => result.current.refresh());
  act(() => result.current.setEditingId(duplicate.uuid));
  act(() => result.current.setSortBy('a2z'));
  await act(async () => rename.resolve({ data: null, res: true }));

  expect(result.current.files).toEqual([recent, duplicate, { ...old, name: 'D' }]);
  expect(result.current.editingId).toBe(duplicate.uuid);
  expect(source.name).toBe('A');
});

it('does not close another dialog when a previous provider has unmounted', async () => {
  const pending = pendingList();

  list.mockReturnValueOnce(pending.promise);

  const { unmount } = mount();

  unmount();
  await act(async () => pending.resolve({ data: null, res: false, shouldCloseModal: true }));
  expect(onClose).not.toHaveBeenCalled();
});

it('submits an Enter then blur once and keeps a late list from restoring the previous name', async () => {
  const { result } = mount();
  const rename = deferred<Awaited<ReturnType<typeof cloudFile.renameFile>>>();
  const pending = pendingList();
  const renamed = { ...old, name: 'D' };

  await waitFor(() => expect(result.current.files).toHaveLength(2));
  list.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ data: [renamed, recent, duplicate], res: true });
  act(() => {
    void result.current.refresh();
  });
  jest.mocked(cloudFile.renameFile).mockReturnValueOnce(rename.promise);
  act(() => result.current.setEditingId(old.uuid));
  act(() => {
    void result.current.fileOperation.rename(old, 'D');
    void result.current.fileOperation.rename(old, 'D');
  });
  await act(async () => rename.resolve({ data: null, res: true }));
  await act(async () => pending.resolve({ data: [old, recent], res: true }));

  expect(cloudFile.renameFile).toHaveBeenCalledTimes(1);
  expect(result.current.files).toEqual([duplicate, recent, renamed]);
  expect(result.current.editingId).toBeNull();
});

it('keeps single-click Welcome handoff separate from editor opens', async () => {
  const welcome = mount(true);
  const editor = mount();

  jest.mocked(cloudFile.openFileInAnotherTab).mockResolvedValue({ data: null, res: true });
  jest.mocked(cloudFile.openFile).mockResolvedValue({ data: null, res: true, shouldCloseModal: true });
  await act(async () => welcome.result.current.fileOperation.open(old));

  expect(cloudFile.openFileInAnotherTab).toHaveBeenCalledWith(old);
  expect(cloudFile.openFile).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => editor.result.current.fileOperation.open(recent));
  expect(cloudFile.openFile).toHaveBeenCalledWith(recent);
  expect(onClose).toHaveBeenCalledTimes(1);
});

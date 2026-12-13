/* eslint-disable reactRefresh/only-export-components */
import type { Dispatch, SetStateAction } from 'react';
import React, { createContext, useEffect, useMemo, useRef, useState } from 'react';

import cloudFile from '@core/helpers/api/cloudFile';
import type { IFile } from '@core/interfaces/IMyCloud';

interface MyCloudContextType {
  editingId: null | string;
  fileOperation: {
    delete: (file: IFile) => Promise<void>;
    download: (file: IFile) => Promise<void>;
    duplicate: (file: IFile) => Promise<void>;
    open: (file: IFile) => Promise<void>;
    rename: (file: IFile, newName: string) => Promise<void>;
  };
  files: IFile[] | undefined;
  /** The first load failed: there is no list to show, which is not the same as having no files */
  isLoadFailed: boolean;
  onClose: () => void;
  /** One click opens a file (home page), instead of selecting it and opening on the second (dialog) */
  opensOnClick: boolean;
  /** Loads the list again, e.g. from the retry button of the failed state */
  refresh: () => Promise<void>;
  selectedId: null | string;
  setEditingId: Dispatch<SetStateAction<null | string>>;
  setSelectedId: Dispatch<SetStateAction<null | string>>;
  setSortBy: Dispatch<SetStateAction<string>>;
  sortBy: string;
}

export const MyCloudContext = createContext<MyCloudContextType>({
  editingId: null,
  fileOperation: {
    delete: async () => {},
    download: async () => {},
    duplicate: async () => {},
    open: async () => {},
    rename: async () => {},
  },
  files: [],
  isLoadFailed: false,
  onClose: () => {},
  opensOnClick: false,
  refresh: async () => {},
  selectedId: null,
  setEditingId: () => {},
  setSelectedId: () => {},
  setSortBy: () => {},
  sortBy: 'recent',
});

interface MyCloudProviderProps {
  children: React.ReactNode;
  fromWelcomePage?: boolean;
  onClose: () => void;
}

export function MyCloudProvider({
  children,
  fromWelcomePage = false,
  onClose,
}: MyCloudProviderProps): React.JSX.Element {
  const [sortBy, setSortBy] = useState('recent');
  const [files, setFiles] = useState<IFile[] | undefined>(undefined);
  const [isLoadFailed, setIsLoadFailed] = useState(false);
  const [editingId, setEditingId] = useState<null | string>(null);
  const [selectedId, setSelectedId] = useState<null | string>(null);

  const mounted = useRef(false);
  const pendingList = useRef<null | symbol>(null);
  const renaming = useRef(new Set<string>());
  const sortedFiles = useMemo(() => {
    if (!files) return undefined;

    const byName = sortBy === 'a2z' || sortBy === 'z2a';
    const ascending = sortBy === 'old' || sortBy === 'a2z';

    return [...files].sort((a, b) => {
      const left = byName ? a.name : a.last_modified_at;
      const right = byName ? b.name : b.last_modified_at;

      if (left === right) return 0;

      return left < right === ascending ? -1 : 1;
    });
  }, [files, sortBy]);

  const refresh = async () => {
    if (!mounted.current) return;

    const request = Symbol();

    pendingList.current = request;
    setIsLoadFailed(false);

    // On the first load the panel displays the error. During a refresh the previous rows stay visible.
    const { data, res, shouldCloseModal } = await cloudFile.list({ silent: files === undefined });

    if (pendingList.current !== request) return;

    pendingList.current = null;

    if (shouldCloseModal) {
      onClose();

      return;
    }

    setIsLoadFailed(!res);

    if (res && data) setFiles(data);
  };

  useEffect(() => {
    mounted.current = true;
    void refresh();

    return () => {
      mounted.current = false;
      pendingList.current = null;
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  const openFile = async (file: IFile) => {
    const { shouldCloseModal } = await (fromWelcomePage ? cloudFile.openFileInAnotherTab : cloudFile.openFile)(file);

    if (!mounted.current) return;

    if (shouldCloseModal) {
      onClose();
    }
  };

  const duplicateFile = async (file: IFile) => {
    const { data, res, shouldCloseModal } = await cloudFile.duplicateFile(file.uuid);

    if (!mounted.current) return;

    if (shouldCloseModal) {
      onClose();

      return;
    }

    refresh();

    if (res && data?.new_file) {
      const newFile = data?.new_file;

      setSelectedId(newFile);
      setEditingId(newFile);
    }
  };

  const renameFile = async (file: IFile, newName: string) => {
    const { uuid } = file;

    // Enter followed by blur can submit the same field twice.
    if (renaming.current.has(uuid)) return;

    renaming.current.add(uuid);

    try {
      if (!newName || file.name === newName) return;

      const { res, shouldCloseModal } = await cloudFile.renameFile(uuid, newName);

      if (!mounted.current) return;

      if (shouldCloseModal) {
        onClose();

        return;
      }

      if (res) {
        setFiles((rows) => rows?.map((row) => (row.uuid === uuid ? { ...row, name: newName } : row)));

        // A list requested before the rename may still have the previous name.
        if (pendingList.current) void refresh();
      }
    } finally {
      renaming.current.delete(uuid);

      if (mounted.current) setEditingId((id) => (id === uuid ? null : id));
    }
  };

  const deleteFile = async (file: IFile) => {
    const { shouldCloseModal } = await cloudFile.deleteFile(file.uuid);

    if (!mounted.current) return;

    if (shouldCloseModal) {
      onClose();

      return;
    }

    refresh();
  };

  return (
    <MyCloudContext
      value={{
        editingId,
        fileOperation: {
          delete: deleteFile,
          download: cloudFile.downloadFile,
          duplicate: duplicateFile,
          open: openFile,
          rename: renameFile,
        },
        files: sortedFiles,
        isLoadFailed,
        onClose,
        opensOnClick: fromWelcomePage,
        refresh,
        selectedId,
        setEditingId,
        setSelectedId,
        setSortBy,
        sortBy,
      }}
    >
      {children}
    </MyCloudContext>
  );
}

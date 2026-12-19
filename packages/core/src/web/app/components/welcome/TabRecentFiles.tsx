import React, { useCallback, useEffect, useRef, useState } from 'react';

import { FolderOpenOutlined } from '@ant-design/icons';

import tabController from '@core/app/actions/tabController';
import type { RecentFile } from '@core/app/components/welcome/GridFileLocal';
import GridFile, { RECENT_FOCUS_ATTR } from '@core/app/components/welcome/GridFileLocal';
import GridNew from '@core/app/components/welcome/GridNew';
import GridPlaceholder from '@core/app/components/welcome/GridPlaceholder';
import { TabEvents } from '@core/app/constants/ipcEvents';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import beamFileHelper from '@core/helpers/beam-file-helper';
import useI18n from '@core/helpers/useI18n';
import communicator from '@core/implementations/communicator';
import fileSystem from '@core/implementations/fileSystem';
import recentMenuUpdater from '@core/implementations/recentMenuUpdater';
import storage from '@core/implementations/storage';

import styles from './TabRecentFiles.module.scss';

const getStoredPaths = (): string[] => storage.get('recent_files') || [];

/** Drops entries removed from the list while a scan was still running */
const keepStored = (files: RecentFile[]): RecentFile[] => {
  const paths = new Set(getStoredPaths());

  return files.filter(({ uuid }) => paths.has(uuid));
};

const readRecentFile = async (filePath: string): Promise<RecentFile> => {
  const base = {
    created_at: '',
    last_modified_at: '',
    name: currentFileManager.extractFileName(filePath),
    size: 0,
    thumbnail_url: null,
    uuid: filePath,
    workarea: null,
  };

  if (!fileSystem.exists(filePath)) return { ...base, status: 'missing' };

  try {
    const fetchPath = fileSystem.getFileURL?.(filePath);

    if (!fetchPath) return { ...base, status: 'unavailable' };

    const resp = await fetch(fetchPath);

    if (!resp.ok) return { ...base, status: 'unavailable' };

    const blob = (await resp.blob()) as File;
    let thumbnail: string | undefined;
    let workarea: null | string = null;
    // read from the .beam header, so the 3D thumbnails get their own backdrop without guessing
    // from the work area (a Promark UV file is not necessarily an inner engraving one)
    let innerEngraving = false;

    const isBeam = filePath.toLowerCase().endsWith('.beam');

    if (isBeam) {
      try {
        ({ innerEngraving, thumbnail, workarea } = await beamFileHelper.readBeamFileInfo(blob));
      } catch (error) {
        console.error('Error reading beam file info:', filePath, error);
      }
    }

    // a .beam without a thumbnail block stays 'no-preview': read as bvg, its binary content would
    // become an svg data uri that never renders (and the whole file would be uri-encoded)
    if (!thumbnail && !isBeam) {
      try {
        ({ thumbnail, workarea } = await beamFileHelper.readBvgFileInfo(blob));
      } catch (error) {
        console.error('Error reading bvg file info:', filePath, error);
      }
    }

    const { birthtime, mtime, size } = fileSystem.statSync(filePath);

    return {
      ...base,
      created_at: birthtime ?? '',
      innerEngraving,
      last_modified_at: mtime,
      size,
      status: thumbnail ? 'ok' : 'no-preview',
      thumbnail_url: thumbnail ?? null,
      workarea: workarea ?? null,
    };
  } catch (error) {
    console.error('Error reading recent file:', filePath, error);

    return { ...base, status: 'unavailable' };
  }
};

const TabRecentFiles = () => {
  const { welcome_page: t } = useI18n();
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const recentFilesRef = useRef<RecentFile[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);
  // index of the card that should take focus once the list has re-rendered
  const pendingFocusIndex = useRef<null | number>(null);
  const [selectedId, setSelectedId] = useState<null | string>(null);
  // false until the first pass over the list is done: an empty list is only "no files" after that
  const [isLoaded, setIsLoaded] = useState(false);
  const scanVersion = useRef(0);
  const needUpdate = useRef(true);
  const isFirstLoad = useRef(true);

  const updateRecentFiles = useCallback((files: RecentFile[]) => {
    recentFilesRef.current = files;
    setRecentFiles(files);
  }, []);

  const getRecentFiles = useCallback(async () => {
    // A drive coming back (or going away) changes no stored path: compare what is on disk with the cards
    if (
      !needUpdate.current &&
      recentFilesRef.current.some(
        ({ status, uuid }) => status === 'unavailable' || (status === 'missing') === fileSystem.exists(uuid),
      )
    ) {
      needUpdate.current = true;
    }

    if (!needUpdate.current) return;

    needUpdate.current = false;

    const version = ++scanVersion.current;
    const filePaths = getStoredPaths();
    const fileInfos: RecentFile[] = [];

    for (const filePath of filePaths) {
      fileInfos.push(await readRecentFile(filePath));

      if (version !== scanVersion.current) return;

      // Every file is read whole for its thumbnail: on the first pass show each card as it is ready,
      // not all of them after the last one. A later refresh swaps the list in one go instead.
      if (isFirstLoad.current) updateRecentFiles(keepStored(fileInfos));
    }
    isFirstLoad.current = false;
    updateRecentFiles(keepStored(fileInfos));
    setIsLoaded(true);
  }, [updateRecentFiles]);

  const onMissing = useCallback(
    (path: string) => {
      const files = recentFilesRef.current;

      pendingFocusIndex.current = files.findIndex(({ uuid }) => uuid === path);
      updateRecentFiles(files.map((file) => (file.uuid === path ? { ...file, status: 'missing' } : file)));
    },
    [updateRecentFiles],
  );

  const onRemove = useCallback(
    (path: string) => {
      const files = recentFilesRef.current;

      storage.set(
        'recent_files',
        getStoredPaths().filter((stored) => stored !== path),
      );
      recentMenuUpdater.update();
      // the next card takes the place of the removed one; the last one hands focus to the previous card
      pendingFocusIndex.current = files.findIndex(({ uuid }) => uuid === path);
      updateRecentFiles(files.filter(({ uuid }) => uuid !== path));
    },
    [updateRecentFiles],
  );

  useEffect(() => {
    const index = pendingFocusIndex.current;

    if (index === null) return;

    pendingFocusIndex.current = null;

    const targets = contentRef.current?.querySelectorAll<HTMLElement>(`[${RECENT_FOCUS_ATTR}]`) ?? [];
    const target = targets[Math.min(index, targets.length - 1)] ?? document.getElementById('welcome-tab-recent-files');

    target?.focus();
  }, [recentFiles]);

  useEffect(() => {
    const onRecentFilesUpdate = () => {
      needUpdate.current = true;

      // A different tab may finish opening its file after Welcome already regained focus.
      if (tabController.isFocused) void getRecentFiles();
    };

    getRecentFiles();
    communicator.on(TabEvents.UpdateRecentFiles, onRecentFilesUpdate);
    tabController.onFocused(getRecentFiles);

    return () => {
      scanVersion.current += 1;
      needUpdate.current = true;
      communicator.off(TabEvents.UpdateRecentFiles, onRecentFilesUpdate);
      tabController.offFocused(getRecentFiles);
    };
  }, [getRecentFiles]);

  return (
    <div>
      <div className={styles.title}>
        <FolderOpenOutlined /> {t.recent_files}
      </div>
      <div className={styles.content} ref={contentRef}>
        <GridNew />
        {/* keyed by path: two folders can each hold a "final.beam" */}
        {recentFiles.map((file) => (
          <GridFile
            file={file}
            key={file.uuid}
            onMissing={onMissing}
            onRemove={onRemove}
            selectedId={selectedId}
            setSelectedId={setSelectedId}
          />
        ))}
        {isLoaded && recentFiles.length === 0 && <GridPlaceholder placeholder={t.recent_files_empty} />}
      </div>
    </div>
  );
};

export default TabRecentFiles;

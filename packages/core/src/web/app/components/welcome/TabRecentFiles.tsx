import React, { useEffect, useRef, useState } from 'react';

import { FolderOpenOutlined } from '@ant-design/icons';

import tabController from '@core/app/actions/tabController';
import GridFile from '@core/app/components/welcome/GridFileLocal';
import GridNew from '@core/app/components/welcome/GridNew';
import GridPlaceholder from '@core/app/components/welcome/GridPlaceholder';
import { TabEvents } from '@core/app/constants/ipcEvents';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import beamFileHelper from '@core/helpers/beam-file-helper';
import useI18n from '@core/helpers/useI18n';
import communicator from '@core/implementations/communicator';
import fileSystem from '@core/implementations/fileSystem';
import storage from '@core/implementations/storage';
import type { IFile } from '@core/interfaces/IMyCloud';

import styles from './TabRecentFiles.module.scss';

const TabRecentFiles = () => {
  const { welcome_page: t } = useI18n();
  const [recentFiles, setRecentFiles] = useState<IFile[]>([]);
  const [selectedId, setSelectedId] = useState<null | string>(null);
  // false until the first pass over the list is done: an empty list is only "no files" after that
  const [isLoaded, setIsLoaded] = useState(false);
  const needUpdate = useRef(true);
  const isFirstLoad = useRef(true);

  const getRecentFiles = async () => {
    if (!needUpdate.current) return;

    needUpdate.current = false;

    const filePaths = storage.get('recent_files') || [];
    const fileInfos: IFile[] = [];

    for (const filePath of filePaths) {
      if (fileSystem.exists(filePath)) {
        const fetchPath = filePath.replaceAll('#', '%23');
        const resp = await fetch(fetchPath);
        const blob = (await resp.blob()) as File;
        let thumbnail: string | undefined;
        let workarea: null | string = null;
        // read from the .beam header, so the 3D thumbnails get their own backdrop without guessing
        // from the work area (a Promark UV file is not necessarily an inner engraving one)
        let innerEngraving = false;

        if (filePath.endsWith('.beam')) {
          try {
            ({ innerEngraving, thumbnail, workarea } = await beamFileHelper.readBeamFileInfo(blob));
          } catch (error) {
            console.error('Error reading beam file info:', filePath, error);
          }
        }

        if (!thumbnail) {
          try {
            ({ thumbnail, workarea } = await beamFileHelper.readBvgFileInfo(blob));
          } catch (error) {
            console.error('Error reading bvg file info:', filePath, error);
          }
        }

        if (thumbnail) {
          const { mtime, size } = fileSystem.statSync(filePath);

          fileInfos.push({
            created_at: '',
            innerEngraving,
            last_modified_at: mtime,
            name: currentFileManager.extractFileName(filePath),
            size,
            thumbnail_url: thumbnail,
            uuid: filePath,
            workarea,
          });

          // Every file is read whole for its thumbnail: on the first pass show each card as it is ready,
          // not all of them after the last one. A later refresh swaps the list in one go instead.
          if (isFirstLoad.current) setRecentFiles([...fileInfos]);
        }
      }
    }
    isFirstLoad.current = false;
    setRecentFiles(fileInfos);
    setIsLoaded(true);
  };

  useEffect(() => {
    const onRecentFilesUpdate = () => {
      needUpdate.current = true;
    };

    getRecentFiles();
    communicator.on(TabEvents.UpdateRecentFiles, onRecentFilesUpdate);
    tabController.onFocused(getRecentFiles);

    return () => {
      communicator.off(TabEvents.UpdateRecentFiles, onRecentFilesUpdate);
      tabController.offFocused(getRecentFiles);
    };
  }, []);

  return (
    <div>
      <div className={styles.title}>
        <FolderOpenOutlined /> {t.recent_files}
      </div>
      <div className={styles.content}>
        <GridNew />
        {/* keyed by path: two folders can each hold a "final.beam" */}
        {recentFiles.map((file) => (
          <GridFile file={file} key={file.uuid} selectedId={selectedId} setSelectedId={setSelectedId} />
        ))}
        {isLoaded && recentFiles.length === 0 && <GridPlaceholder placeholder={t.recent_files_empty} />}
      </div>
    </div>
  );
};

export default TabRecentFiles;

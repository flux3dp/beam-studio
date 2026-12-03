import type { DragEventHandler } from 'react';
import React, { memo, use, useCallback, useEffect, useRef, useState } from 'react';

import alertCaller from '@core/app/actions/alert-caller';
import DeviceConstants from '@core/app/constants/device-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import DeviceMaster from '@core/helpers/device-master';

import styles from './MonitorFilelist.module.scss';
import Breadcrumbs from './widgets/Breadcrumbs';
import DirectoryItem from './widgets/DirectoryItem';
import FileItem from './widgets/FileItem';

interface Props {
  path: string;
}

const LS_RETRIES = 3;
const LS_RETRY_DELAY_MS = 2000;

const MonitorFilelist = ({ path }: Props): React.JSX.Element => {
  const containerRef = useRef<HTMLDivElement>(null);
  const doUsbExist = useRef<boolean | undefined>(undefined);
  const [contents, setContents] = useState<{
    directories: string[];
    files: string[];
    path?: string;
  }>({
    directories: [],
    files: [],
  });
  const { setShouldUpdateFileList, shouldUpdateFileList, uploadFile } = use(MonitorContext);

  const preventDefaultEvent: DragEventHandler<HTMLDivElement> = useCallback((e) => e.preventDefault(), []);

  const handleContainerDrop: DragEventHandler<HTMLDivElement> = (e) => {
    const [file] = e.dataTransfer.files;

    if (file && file.name.endsWith('.fc')) {
      uploadFile(file);
    }
  };

  const checkUsbDirectoryExistance = async () => {
    try {
      await DeviceMaster.ls('USB');
      doUsbExist.current = true;
    } catch {
      doUsbExist.current = false;
    }
  };

  // The listing being retried, so a newer one (another folder, a refresh) can call it off.
  const retryTimer = useRef<NodeJS.Timeout | null>(null);

  const updateContents = async (attempt = 0) => {
    if (retryTimer.current) {
      clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }

    // A failed or foreign listing is usually the control socket reconnecting: try again a moment
    // later rather than right after it comes back, a few times, then leave the list empty.
    const retryLater = () => {
      setContents({ directories: [], files: [], path });

      if (attempt < LS_RETRIES) {
        retryTimer.current = setTimeout(() => updateContents(attempt + 1), LS_RETRY_DELAY_MS);
      }
    };
    let res: { directories?: string[]; error?: string; files?: string[] };

    try {
      res = await DeviceMaster.ls(path);
    } catch (error) {
      console.error('Failed to list', path, error);
      retryLater();

      return;
    }

    if (res?.error && res.error !== DeviceConstants.NOT_EXIST) {
      alertCaller.popUpError({ id: 'ls error', message: res.error });
      setContents({ directories: [], files: [], path });

      return;
    }

    // An "ok" that is not this listing (seen while the monitor reconnects) carries neither array.
    if (!Array.isArray(res?.directories) || !Array.isArray(res?.files)) {
      console.error('Not a listing of', path, res);
      retryLater();

      return;
    }

    const directories = [...res.directories];
    const { files } = res;

    if (doUsbExist.current === undefined && path === '') {
      await checkUsbDirectoryExistance();
    }

    if (!doUsbExist.current && path === '') {
      const i = directories.indexOf('USB');

      if (i >= 0) {
        directories.splice(i, 1);
      }
    }

    setContents({ directories, files, path });
  };

  useEffect(() => {
    updateContents();

    return () => {
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [path]);
  useEffect(() => {
    if (shouldUpdateFileList) {
      setShouldUpdateFileList(false);
      updateContents();
    }
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [shouldUpdateFileList]);

  const { directories, files, path: contentsPath } = contents;

  return (
    <div>
      <Breadcrumbs />
      <div
        className={styles.container}
        onDragEnter={preventDefaultEvent}
        onDragOver={preventDefaultEvent}
        onDrop={handleContainerDrop}
        ref={containerRef}
      >
        {contentsPath === path
          ? directories.map((folder: string) => <DirectoryItem key={`${path}/${folder}`} name={folder} />)
          : null}
        {contentsPath === path
          ? files.map((file: string) => <FileItem fileName={file} key={`${path}/${file}`} path={path} />)
          : null}
      </div>
    </div>
  );
};

export default memo(MonitorFilelist);

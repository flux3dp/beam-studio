// This file is modified from packages/core/src/web/app/components/dialogs/myCloud/GridFile.tsx

import type { Dispatch, SetStateAction } from 'react';
import React, { useMemo } from 'react';

import classNames from 'classnames';

import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { isInnerEngravingFile } from '@core/helpers/addOn/innerEngraving';
import { setFileInAnotherTab } from '@core/helpers/fileImportHelper';
import formatFileDate from '@core/helpers/formatFileDate';
import type { IFile } from '@core/interfaces/IMyCloud';

import styles from './GridFile.module.scss';

interface Props {
  file: IFile;
  selectedId: null | string;
  setSelectedId: Dispatch<SetStateAction<null | string>>;
}

const getFileSize = (bytes: number) => {
  const k = 1000;
  const units = ['B', 'KB', 'MB', 'GB'];
  let size = bytes;
  let i = 0;

  for (; i < units.length - 1; i += 1) {
    if (size > k) {
      size /= k;
    } else {
      break;
    }
  }

  return size.toFixed(1) + units[i];
};

const GridFileLocal = ({ file, selectedId, setSelectedId }: Props): React.JSX.Element => {
  const workarea = getWorkarea(file.workarea as WorkAreaModel);
  const isSelected = useMemo(() => selectedId === file.uuid, [selectedId, file]);
  const is3d = isInnerEngravingFile(file);
  // The last two folders of the path tell files of the same name apart; the full path is in the tooltip
  const folder = useMemo(() => {
    const separator = file.uuid.includes('\\') ? '\\' : '/';
    const folders = file.uuid.split(separator).slice(0, -1).filter(Boolean);

    return (folders.length > 2 ? `…${separator}` : '') + folders.slice(-2).join(separator);
  }, [file.uuid]);

  // One click opens the file, like every other card on the home page. `detail` counts the clicks of a
  // multi-click, so a double click from habit still opens it once.
  const onClick = (e: React.MouseEvent<HTMLElement>) => {
    setSelectedId(file.uuid);

    if (e.detail <= 1) setFileInAnotherTab({ filePath: file.uuid, type: 'recent' });
  };

  return (
    <div className={classNames(styles.grid, { [styles.selected]: isSelected })}>
      <div className={styles['img-container']} onClick={onClick}>
        <div
          className={classNames(styles['guide-lines'], { [styles.plain]: is3d })}
          // the picture stays inline because its path is resolved at runtime, not by the bundler
          style={is3d ? undefined : { background: "url('core-img/flux-plus/guide-lines.png')" }}
        >
          <img src={file.thumbnail_url!} />
        </div>
      </div>
      <div className={styles.name}>
        <div className={styles.display} onClick={onClick}>
          {file.name}
        </div>
      </div>
      <div className={styles.info}>
        {folder && (
          <div className={styles.folder} title={file.uuid}>
            {folder}
          </div>
        )}
        <div>
          {workarea?.label} &bull; {getFileSize(file.size)}
        </div>
        {formatFileDate(file.last_modified_at)}
      </div>
    </div>
  );
};

export default GridFileLocal;

// This file is modified from packages/core/src/web/app/components/dialogs/myCloud/GridFile.tsx

import type { Dispatch, SetStateAction } from 'react';
import React, { useId, useMemo } from 'react';

import { FileOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import classNames from 'classnames';
import { match } from 'ts-pattern';

import { getWorkareaLabel } from '@core/app/components/browserCopies/utils/copyLabels';
import { isInnerEngravingFile } from '@core/helpers/addOn/innerEngraving';
import { setFileInAnotherTab } from '@core/helpers/fileImportHelper';
import formatFileDate from '@core/helpers/formatFileDate';
import useI18n from '@core/helpers/useI18n';
import fileSystem from '@core/implementations/fileSystem';
import type { IFile } from '@core/interfaces/IMyCloud';

import styles from './GridFile.module.scss';
import RecentFileActions from './RecentFileActions';

/**
 * - missing: the path no longer exists (moved, deleted, drive unplugged)
 * - unavailable: the file exists but could not be read
 * - no-preview: read, but it has no thumbnail; it still opens
 */
export type RecentFileStatus = 'missing' | 'no-preview' | 'ok' | 'unavailable';

export type RecentFile = IFile & { status: RecentFileStatus };

/** Marks the element that takes focus for a card, so focus can move to a neighbour when a card changes */
export const RECENT_FOCUS_ATTR = 'data-recent-focus';

interface Props {
  file: RecentFile;
  onMissing: (path: string) => void;
  onRemove: (path: string) => void;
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

const GridFileLocal = ({ file, onMissing, onRemove, selectedId, setSelectedId }: Props): React.JSX.Element => {
  const { welcome_page: t } = useI18n();
  const id = useId();
  const nameId = `${id}-name`;
  const pathId = `${id}-path`;
  const workarea = getWorkareaLabel(file.workarea);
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

    if (e.detail > 1) return;

    // The list may be older than the disk: a file moved away since gets its "not found" card instead of an error
    if (!fileSystem.exists(file.uuid)) {
      onMissing(file.uuid);

      return;
    }

    setFileInAnotherTab({ filePath: file.uuid, type: 'recent' });
  };

  const fullPath = (
    <span hidden id={pathId}>
      {file.uuid}
    </span>
  );
  const folderLine = folder && (
    <div className={styles.folder} title={file.uuid}>
      {folder}
    </div>
  );

  const withActions = (card: React.JSX.Element) => (
    <RecentFileActions file={file} onRemove={() => onRemove(file.uuid)}>
      {card}
    </RecentFileActions>
  );

  if (file.status === 'missing' || file.status === 'unavailable') {
    const statusText = match(file.status)
      .with('missing', () => t.recent_file_not_found)
      .with('unavailable', () => t.recent_file_unavailable)
      .exhaustive();

    return withActions(
      <div className={classNames(styles.grid, styles['unopenable'])}>
        <div className={styles['status-container']}>
          <div className={styles['status-content']}>
            <span className={styles['status-text']}>{statusText}</span>
            <Button
              aria-describedby={`${nameId} ${pathId}`}
              onClick={() => onRemove(file.uuid)}
              {...{ [RECENT_FOCUS_ATTR]: true }}
            >
              {t.remove_from_recent}
            </Button>
          </div>
        </div>
        <div className={styles.name}>
          <div className={classNames(styles.display, styles['static-name'])} id={nameId}>
            {file.name}
          </div>
        </div>
        <div className={styles.info}>{folderLine}</div>
        {fullPath}
      </div>,
    );
  }

  return withActions(
    <div className={classNames(styles.grid, { [styles.selected]: isSelected })}>
      <button
        aria-describedby={pathId}
        aria-label={file.name}
        className={styles['open-button']}
        onClick={onClick}
        type="button"
        {...{ [RECENT_FOCUS_ATTR]: true }}
      >
        <span className={styles['img-container']}>
          {file.status === 'no-preview' ? (
            <span className={classNames(styles['guide-lines'], styles.plain, styles['no-preview'])}>
              <FileOutlined aria-hidden className={styles['no-preview-icon']} />
              <span>{t.recent_preview_unavailable}</span>
            </span>
          ) : (
            <span
              className={classNames(styles['guide-lines'], { [styles.plain]: is3d })}
              // the picture stays inline because its path is resolved at runtime, not by the bundler
              style={is3d ? undefined : { background: "url('core-img/flux-plus/guide-lines.png')" }}
            >
              <img alt="" src={file.thumbnail_url!} />
            </span>
          )}
        </span>
        <span className={styles.name}>
          <span className={styles.display}>{file.name}</span>
        </span>
      </button>
      <div className={styles.info}>
        {folderLine}
        <div>{[workarea, getFileSize(file.size)].filter(Boolean).join(' • ')}</div>
        {formatFileDate(file.last_modified_at)}
      </div>
      {fullPath}
    </div>,
  );
};

export default GridFileLocal;

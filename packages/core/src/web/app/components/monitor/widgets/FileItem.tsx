import type { SyntheticEvent } from 'react';
import React, { use, useEffect, useId, useState } from 'react';

import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { ItemType } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import deviceMaster from '@core/helpers/device-master';
import useI18n from '@core/helpers/useI18n';

import styles from './FileItem.module.scss';

const DEFAULT_IMAGE = 'img/ph_s.png';

interface Props {
  fileName: string;
  path: string;
  /** Roving tab stop of the file grid: 0 for the one tile the grid is entered on, -1 otherwise. */
  tabIndex?: number;
}

interface State {
  fileInfo?: [string, { [key: string]: number | string }, Blob, { [key: string]: number | string }];
  imgSrc?: string;
}

const onImageError = (evt: SyntheticEvent<HTMLImageElement>) => {
  evt.currentTarget.src = 'img/ph_s.png';
};

const FileItem = ({ fileName, path, tabIndex = -1 }: Props): React.JSX.Element => {
  const lang = useI18n();
  const id = useId();
  const [state, setState] = useState<State>({});

  useEffect(() => {
    const getStates = async () => {
      const res = await deviceMaster.fileInfo(path, fileName);
      let imgSrc: string;

      if (res && res[2] instanceof Blob) {
        imgSrc = URL.createObjectURL(res[2]);
      }

      if (state.imgSrc) {
        URL.revokeObjectURL(state.imgSrc);
      }

      setState({
        fileInfo: res as [string, { [key: string]: number | string }, Blob, { [key: string]: number | string }],
        imgSrc,
      });
    };

    getStates();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [path, fileName]);

  const { highlightedItem, onHighlightItem, onSelectFile } = use(MonitorContext);
  const { fileInfo, imgSrc } = state;
  const isSelected = highlightedItem.name === fileName && highlightedItem.type === ItemType.FILE;

  return (
    <div
      aria-label={sprintf(lang.monitor.file_item_name, fileName)}
      aria-selected={isSelected}
      className={classNames(styles.container)}
      data-filename={fileName}
      data-item-type={ItemType.FILE}
      data-test-key={fileName}
      id={id}
      onClick={() => onHighlightItem({ name: fileName, type: ItemType.FILE })}
      onDoubleClick={() => onSelectFile(fileName, fileInfo)}
      role="option"
      tabIndex={tabIndex}
      title={fileName}
    >
      <div className={classNames(styles['img-container'], { [styles.selected]: isSelected })}>
        <img alt="" onError={onImageError} src={imgSrc || DEFAULT_IMAGE} />
      </div>
      <div className={classNames(styles.name, { [styles.selected]: isSelected })}>{fileName}</div>
    </div>
  );
};

export default FileItem;

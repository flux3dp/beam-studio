import React, { use, useEffect, useId, useState } from 'react';

import { FileOutlined } from '@ant-design/icons';
import { sprintf } from 'sprintf-js';

import { ItemType } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import deviceMaster from '@core/helpers/device-master';
import useI18n from '@core/helpers/useI18n';

import styles from './FileItem.module.scss';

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

const FileItem = ({ fileName, path, tabIndex = -1 }: Props): React.JSX.Element => {
  const lang = useI18n();
  const id = useId();
  const [state, setState] = useState<State>({});

  useEffect(() => {
    let current = true;
    let imgSrc: string | undefined;

    const load = async () => {
      try {
        const res = await deviceMaster.fileInfo(path, fileName);

        if (!current) return;

        if (res?.[2] instanceof Blob && res[2].size > 0) imgSrc = URL.createObjectURL(res[2]);

        setState({ fileInfo: res as State['fileInfo'], imgSrc });
      } catch {
        if (current) setState({});
      }
    };

    setState({});
    void load();

    return () => {
      current = false;

      if (imgSrc) URL.revokeObjectURL(imgSrc);
    };
  }, [path, fileName]);

  const { highlightedItem, onHighlightItem, onSelectFile } = use(MonitorContext);
  const { fileInfo, imgSrc } = state;
  const isSelected = highlightedItem.name === fileName && highlightedItem.type === ItemType.FILE;

  return (
    <div
      aria-label={sprintf(lang.monitor.file_item_name, fileName)}
      aria-selected={isSelected}
      className={styles.container}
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
      <div className={styles['img-container']}>
        {imgSrc ? (
          <img alt="" onError={() => setState((previous) => ({ ...previous, imgSrc: undefined }))} src={imgSrc} />
        ) : (
          <FileOutlined aria-hidden className={styles.placeholder} />
        )}
      </div>
      <div className={styles.name}>{fileName}</div>
    </div>
  );
};

export default FileItem;

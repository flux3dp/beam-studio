import React, { use, useId } from 'react';

import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { ItemType } from '@core/app/constants/monitor-constants';
import { MonitorContext } from '@core/app/contexts/MonitorContext';
import useI18n from '@core/helpers/useI18n';

import styles from './DirectoryItem.module.scss';

interface Props {
  name: string;
  /** Roving tab stop of the file grid: 0 for the one tile the grid is entered on, -1 otherwise. */
  tabIndex?: number;
}

const DirectoryItem = ({ name, tabIndex = -1 }: Props): React.JSX.Element => {
  const lang = useI18n();
  const id = useId();
  const { highlightedItem, onHighlightItem, onSelectFolder } = use(MonitorContext);
  const isSelected = highlightedItem.type === ItemType.FOLDER && highlightedItem.name === name;

  const handleClick = () => onHighlightItem({ name, type: ItemType.FOLDER });
  const handleDoubleClick = () => onSelectFolder(name);

  return (
    <div
      aria-label={sprintf(lang.monitor.folder_item_name, name)}
      aria-selected={isSelected}
      className={styles.container}
      data-filename={name}
      data-item-type={ItemType.FOLDER}
      id={id}
      onClick={handleClick}
      onDoubleClick={handleDoubleClick}
      role="option"
      tabIndex={tabIndex}
      title={name}
    >
      <div className={classNames(styles['img-container'], { [styles.selected]: isSelected })}>
        <img alt="" src="img/folder.svg" />
      </div>
      <div className={classNames(styles.name, { [styles.selected]: isSelected })}>{name}</div>
    </div>
  );
};

export default DirectoryItem;

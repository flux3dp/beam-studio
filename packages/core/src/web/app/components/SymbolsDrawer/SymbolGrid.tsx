import React from 'react';

import type { MenuProps } from 'antd';
import { Dropdown, Empty } from 'antd';
import classNames from 'classnames';

import styles from './SymbolsDrawer.module.scss';

export interface SymbolGridItem {
  id: string;
  name: string;
  sub?: string;
  thumbnail: string;
}

interface SymbolGridProps {
  emptyText: string;
  getMenu: (item: SymbolGridItem) => MenuProps['items'];
  items: SymbolGridItem[];
  onItemClick: (id: string, event: React.MouseEvent) => void;
  onOpen: (item: SymbolGridItem) => void;
  selected: Set<string>;
}

/** Thumbnails and names; double click inserts, right click opens the item menu */
const SymbolGrid = ({ emptyText, getMenu, items, onItemClick, onOpen, selected }: SymbolGridProps) => {
  if (!items.length) return <Empty description={emptyText} image={Empty.PRESENTED_IMAGE_SIMPLE} />;

  return (
    <div className={styles.grid} role="listbox">
      {items.map((item) => (
        <Dropdown key={item.id} menu={{ items: getMenu(item) }} trigger={['contextMenu']}>
          <div
            aria-selected={selected.has(item.id)}
            className={classNames(styles.item, { [styles.selected]: selected.has(item.id) })}
            data-testid={`symbol-item-${item.id}`}
            onClick={(event) => onItemClick(item.id, event)}
            onContextMenu={(event) => {
              if (!selected.has(item.id)) onItemClick(item.id, event);
            }}
            onDoubleClick={() => onOpen(item)}
            role="option"
            title={item.name}
          >
            {item.thumbnail ? (
              <img alt={item.name} className={styles.thumbnail} draggable={false} src={item.thumbnail} />
            ) : (
              <div className={styles.placeholder} />
            )}
            <div className={styles.name}>{item.name}</div>
            {item.sub && <div className={styles.sub}>{item.sub}</div>}
          </div>
        </Dropdown>
      ))}
    </div>
  );
};

export default SymbolGrid;

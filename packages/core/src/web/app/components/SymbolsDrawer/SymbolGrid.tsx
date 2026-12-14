import React from 'react';

import { EllipsisOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Dropdown, Empty } from 'antd';
import classNames from 'classnames';

import useI18n from '@core/helpers/useI18n';

import styles from './SymbolsDrawer.module.scss';
import type { SelectModifiers } from './useMultiSelect';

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
  onItemClick: (id: string, modifiers?: SelectModifiers) => void;
  onOpen: (item: SymbolGridItem) => void;
  selected: Set<string>;
}

/**
 * Thumbnails and names; double click inserts. The item menu opens from the "…" button shown on hover
 * (always shown on touch screens), like the My Cloud grid, or from a right click.
 */
const SymbolGrid = ({ emptyText, getMenu, items, onItemClick, onOpen, selected }: SymbolGridProps) => {
  const { symbol: t } = useI18n();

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
            // opening the menu is not a selection click: modifiers are ignored (docs/prd/symbol.md S8)
            onContextMenu={() => {
              if (!selected.has(item.id)) onItemClick(item.id);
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
            {/* React events from the portaled menu bubble through here too, so none reach the item */}
            <span
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => event.stopPropagation()}
              onDoubleClick={(event) => event.stopPropagation()}
            >
              <Dropdown menu={{ items: getMenu(item) }} placement="bottomRight" trigger={['click']}>
                <button
                  aria-label={t.more_actions}
                  className={styles['more-button']}
                  data-testid={`symbol-more-${item.id}`}
                  // the menu acts on the selection, so an unselected item takes it over like a right click
                  // does, whatever modifier keys are held
                  onClick={() => {
                    if (!selected.has(item.id)) onItemClick(item.id);
                  }}
                  title={t.more_actions}
                  type="button"
                >
                  <EllipsisOutlined />
                </button>
              </Dropdown>
            </span>
            <div className={styles.name}>{item.name}</div>
            {item.sub && <div className={styles.sub}>{item.sub}</div>}
          </div>
        </Dropdown>
      ))}
    </div>
  );
};

export default SymbolGrid;

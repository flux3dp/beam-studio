import React from 'react';

import { EllipsisOutlined } from '@ant-design/icons';
import type { DropdownProps, MenuProps } from 'antd';
import { Dropdown } from 'antd';
import classNames from 'classnames';

import LeftPanelIcons from '@core/app/icons/left-panel/LeftPanelIcons';
import useI18n from '@core/helpers/useI18n';

import styles from './SymbolsDrawer.module.scss';
import type { SelectModifiers } from './useMultiSelect';

// The drawer and its portalled menus share the React key event path.
// Keep menu state local so opening one menu doesn't rerender the grid.
function ActionDropdown(props: DropdownProps) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<HTMLElement | null>(null);

  return (
    <Dropdown
      {...props}
      menu={{
        ...props.menu,
        onKeyDown: (event) => {
          if (event.key !== 'Escape') return;

          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        },
      }}
      onOpenChange={(value) => {
        if (value && document.activeElement instanceof HTMLElement) trigger.current = document.activeElement;

        setOpen(value);
      }}
      open={open}
    />
  );
}

export interface SymbolGridItem {
  id: string;
  name: string;
  sub?: string;
  thumbnail: string;
}

interface SymbolGridProps {
  emptyAction?: React.ReactNode;
  emptyHint?: string;
  emptyText: string;
  getMenu: (item: SymbolGridItem) => MenuProps['items'];
  items: SymbolGridItem[];
  onItemClick: (id: string, modifiers?: SelectModifiers) => void;
  onOpen: (item: SymbolGridItem) => void;
  onSelectAll: () => void;
  selected: Set<string>;
}

/**
 * Thumbnails and names; double click inserts. The item menu opens from the "…" button shown on hover
 * (always shown on touch screens), like the My Cloud grid, or from a right click.
 */
const SymbolGrid = ({
  emptyAction,
  emptyHint,
  emptyText,
  getMenu,
  items,
  onItemClick,
  onOpen,
  onSelectAll,
  selected,
}: SymbolGridProps) => {
  const { symbol: t } = useI18n();

  const handleGridKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.target as Node)) return;

    const selectAll = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a';

    if (!selectAll && event.key !== 'Delete' && event.key !== 'Backspace') return;

    // The canvas retains its selection behind the drawer. Deletion requires a menu action.
    event.preventDefault();
    event.stopPropagation();

    if (selectAll && !event.repeat) onSelectAll();
  };

  if (!items.length) {
    return (
      <div className={styles.empty}>
        <span aria-hidden className={styles['empty-icon']}>
          <LeftPanelIcons.Symbols />
        </span>
        <span role="status">{emptyText}</span>
        {emptyHint && <span className={styles.hint}>{emptyHint}</span>}
        {emptyAction}
      </div>
    );
  }

  return (
    <div
      aria-label={t.symbols}
      aria-multiselectable
      className={styles.grid}
      onKeyDown={handleGridKeyDown}
      role="listbox"
    >
      {items.map((item) => (
        <ActionDropdown key={item.id} menu={{ items: getMenu(item) }} trigger={['contextMenu']}>
          <div
            aria-label={[item.name, item.sub].filter(Boolean).join(', ')}
            aria-selected={selected.has(item.id)}
            className={classNames(styles.item, { [styles.selected]: selected.has(item.id) })}
            data-testid={`symbol-item-${item.id}`}
            onClick={(event) => onItemClick(item.id, event)}
            // opening the menu is not a selection click: modifiers are ignored (docs/prd/symbol.md S8)
            onContextMenu={() => {
              if (!selected.has(item.id)) onItemClick(item.id);
            }}
            onDoubleClick={() => onOpen(item)}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget || (event.key !== ' ' && event.key !== 'Enter')) return;

              event.preventDefault();
              event.stopPropagation();

              if (event.repeat) return;

              if (event.key === 'Enter') onOpen(item);
              else onItemClick(item.id, event);
            }}
            role="option"
            tabIndex={0}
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
              <ActionDropdown menu={{ items: getMenu(item) }} placement="bottomRight" trigger={['click']}>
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
              </ActionDropdown>
            </span>
            <div className={styles.name}>{item.name}</div>
            {item.sub && <div className={styles.sub}>{item.sub}</div>}
          </div>
        </ActionDropdown>
      ))}
    </div>
  );
};

export default SymbolGrid;

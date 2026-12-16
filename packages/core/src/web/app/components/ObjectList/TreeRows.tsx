import React, { memo, useCallback, useLayoutEffect, useRef, useState } from 'react';

import {
  CheckOutlined,
  EyeInvisibleOutlined,
  HolderOutlined,
  LockOutlined,
  MoreOutlined,
  RightOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Dropdown, Tooltip } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import ObjectThumbnail from '@core/app/components/beambox/ObjectThumbnail';
import LayerPanelIcons from '@core/app/icons/layer-panel/LayerPanelIcons';
import useI18n from '@core/helpers/useI18n';

import { countCodePoints, NAME_LIMIT } from './commands';
import styles from './ObjectList.module.scss';
import TypeGlyph from './TypeGlyph';
import type { LayerRow, ObjectRow, ProtectionReason } from './types';
import useObjectCount from './useObjectCount';

export type MenuItems = NonNullable<MenuProps['items']>;

const useProtectionLabel = () => {
  const { object_list: t } = useI18n();

  return useCallback(
    (reason: ProtectionReason) =>
      match(reason)
        .with('layer-hidden', () => t.layer_hidden)
        .with('layer-locked', () => t.layer_locked)
        .with('object-hidden', () => t.object_hidden)
        .exhaustive(),
    [t],
  );
};

interface RowProps<T> {
  id: string;
  isFocused: boolean;
  onPointerActivate: (row: T, event: React.MouseEvent) => void;
  row: T;
  rowHeight: number;
  top: number;
}

export const LayerHeading = memo(({ id, isFocused, onPointerActivate, row, rowHeight, top }: RowProps<LayerRow>) => {
  const { object_list: t } = useI18n();
  const objectCount = useObjectCount();
  const { layer } = row;
  const count = row.matchCount;
  const statuses = [layer.isHidden && t.layer_hidden, layer.isLocked && t.layer_locked].filter(Boolean);
  const label = [sprintf(t.layer_summary, { name: layer.displayName, objects: objectCount(count) }), ...statuses].join(
    ', ',
  );

  return (
    <div
      aria-expanded={row.expanded}
      aria-label={label}
      aria-level={1}
      aria-posinset={row.posInSet}
      aria-setsize={row.setSize}
      className={classNames(styles.row, styles.layer, { [styles.focused]: isFocused })}
      data-key={row.key}
      id={id}
      onClick={(event) => onPointerActivate(row, event)}
      role="treeitem"
      style={{ height: rowHeight, top }}
    >
      <RightOutlined className={classNames(styles.chevron, { [styles.open]: row.expanded })} />
      {layer.isFullColor ? (
        <LayerPanelIcons.FullColor className={styles.fullColor} />
      ) : (
        <span className={styles.swatch} style={{ backgroundColor: layer.color }} />
      )}
      <span className={classNames(styles.name, { [styles.muted]: layer.isHidden })} title={layer.displayName}>
        {layer.displayName}
      </span>
      <span className={styles.badges}>
        {layer.isHidden && <EyeInvisibleOutlined className={styles.status} />}
        {layer.isLocked && <LockOutlined className={styles.status} />}
      </span>
      <span className={styles.count}>{count}</span>
    </div>
  );
});

interface RenameInputProps {
  initialValue: string;
  /** The value to commit, or null to cancel (Escape, leaving the field) */
  onEnd: (value: null | string) => void;
}

/** In-place name field: Enter commits, Escape or leaving it cancels; typing never reaches the tree or the canvas */
const RenameInput = ({ initialValue, onEnd }: RenameInputProps): React.JSX.Element => {
  const { object_list: t } = useI18n();
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);
  const isDone = useRef(false);
  const isTooLong = countCodePoints(value.trim()) > NAME_LIMIT;
  const finish = (result: null | string) => {
    if (isDone.current) return;

    isDone.current = true;
    onEnd(result);
  };

  useLayoutEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.select();
  }, []);

  return (
    <Tooltip open={isTooLong} placement="bottom" title={sprintf(t.name_too_long, { limit: NAME_LIMIT })}>
      <input
        aria-invalid={isTooLong || undefined}
        aria-label={t.name_field}
        className={classNames(styles.renameInput, { [styles.invalid]: isTooLong })}
        onBlur={() => finish(null)}
        onChange={(event) => setValue(event.target.value)}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          event.stopPropagation();

          if (event.nativeEvent.isComposing) return;

          if (event.key === 'Enter') {
            event.preventDefault();

            if (!isTooLong) finish(value);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            finish(null);
          }
        }}
        ref={inputRef}
        spellCheck={false}
        type="text"
        value={value}
      />
    </Tooltip>
  );
};

interface ObjectItemProps extends RowProps<ObjectRow> {
  /** A single editable object outside a search: its grip can restack it */
  canDrag: boolean;
  canRename: boolean;
  hasMenu: boolean;
  isDragged: boolean;
  isMenuOpen: boolean;
  isRenaming: boolean;
  isSelected: boolean;
  /** Built only while the menu is open */
  menuItems: MenuItems | null;
  onGripPointerDown: (row: ObjectRow, event: React.PointerEvent) => void;
  onMenuAction: (row: ObjectRow, key: string) => void;
  onMenuOpenChange: (row: ObjectRow, isOpen: boolean) => void;
  onRenameEnd: (row: ObjectRow, value: null | string) => void;
  onRenameStart: (row: ObjectRow) => void;
}

export const ObjectItem = memo(
  ({
    canDrag,
    canRename,
    hasMenu,
    id,
    isDragged,
    isFocused,
    isMenuOpen,
    isRenaming,
    isSelected,
    menuItems,
    onGripPointerDown,
    onMenuAction,
    onMenuOpenChange,
    onPointerActivate,
    onRenameEnd,
    onRenameStart,
    row,
    rowHeight,
    top,
  }: ObjectItemProps) => {
    const { object_list: t } = useI18n();
    const objectCount = useObjectCount();
    const protectionLabel = useProtectionLabel();
    const { entry, layer, protection } = row;
    const reason = protection ? protectionLabel(protection) : null;
    const shownLabel = entry.suffix ? `${entry.label} ${entry.suffix}` : entry.label;
    const members = entry.memberCount === null ? null : objectCount(entry.memberCount);
    const details = [
      entry.label === entry.typeLabel ? null : entry.typeLabel,
      members,
      layer.displayName,
      reason,
    ].filter(Boolean);
    // The contour follows the layer colour. Photographs keep their own colours.
    const color = layer.isFullColor ? undefined : layer.color;

    const menuButton = hasMenu && !protection && !isRenaming && (
      <button
        aria-expanded={isMenuOpen}
        aria-haspopup="menu"
        aria-label={sprintf(t.actions_for, { name: shownLabel })}
        className={styles.more}
        onClick={(event) => {
          event.stopPropagation();

          if (!isMenuOpen) onMenuOpenChange(row, true);
        }}
        tabIndex={-1}
        type="button"
      >
        <MoreOutlined />
      </button>
    );

    return (
      <div
        aria-disabled={protection ? true : undefined}
        aria-label={[shownLabel, ...details].join(', ')}
        aria-level={2}
        aria-posinset={row.posInSet}
        aria-selected={isSelected}
        aria-setsize={row.setSize}
        className={classNames(styles.row, styles.object, {
          [styles.disabled]: Boolean(protection),
          [styles.dragged]: isDragged,
          [styles.focused]: isFocused,
          [styles.menuOpen]: isMenuOpen,
          [styles.renaming]: isRenaming,
          [styles.selected]: isSelected,
          [styles.withMenu]: hasMenu && !protection,
        })}
        data-key={row.key}
        id={id}
        onClick={(event) => onPointerActivate(row, event)}
        onContextMenu={(event) => {
          if (protection || !hasMenu) return;

          event.preventDefault();
          onMenuOpenChange(row, true);
        }}
        role="treeitem"
        style={{ height: rowHeight, top }}
        title={isRenaming ? undefined : [shownLabel, details.join(' · ')].join(' — ')}
      >
        {/* the drag grip: pointer only, the row menu and Alt+Up/Down do the same from the keyboard */}
        {canDrag ? (
          <span aria-hidden="true" className={styles.grip} onPointerDown={(event) => onGripPointerDown(row, event)}>
            <HolderOutlined />
          </span>
        ) : (
          <span aria-hidden="true" />
        )}
        <span className={styles.glyph} style={color ? { color } : undefined}>
          <ObjectThumbnail element={entry.element} fallback={<TypeGlyph kind={entry.glyph} />} size={24} />
        </span>
        {isRenaming ? (
          <RenameInput initialValue={entry.name ?? entry.label} onEnd={(value) => onRenameEnd(row, value)} />
        ) : (
          <span
            className={styles.label}
            onDoubleClick={(event) => {
              if (!canRename || protection || event.shiftKey || event.metaKey || event.ctrlKey) return;

              event.stopPropagation();
              onRenameStart(row);
            }}
          >
            <span className={styles.text}>{entry.label}</span>
            {entry.suffix && <span className={styles.suffix}>{entry.suffix}</span>}
          </span>
        )}
        {entry.memberCount !== null ? <span className={styles.count}>{entry.memberCount}</span> : <span />}
        <span className={styles.end}>
          {protection === 'layer-locked' && <LockOutlined className={styles.status} />}
          {(protection === 'layer-hidden' || protection === 'object-hidden') && (
            <EyeInvisibleOutlined className={styles.status} />
          )}
          {!protection && isSelected && <CheckOutlined className={styles.check} />}
          {/* A closed Dropdown still mounts a portal with effects on every recycled row. */}
          {menuButton && isMenuOpen ? (
            <Dropdown
              autoFocus
              menu={{
                items: menuItems ?? [],
                onClick: ({ domEvent, key }) => {
                  domEvent.stopPropagation();
                  onMenuAction(row, key);
                },
              }}
              onOpenChange={(isOpen) => onMenuOpenChange(row, isOpen)}
              open
              placement="bottomRight"
              trigger={['click']}
            >
              {menuButton}
            </Dropdown>
          ) : (
            menuButton
          )}
        </span>
      </div>
    );
  },
);

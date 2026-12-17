import type { KeyboardEvent, ReactNode, Ref } from 'react';
import React, { useEffect, useRef, useState } from 'react';

import { CheckOutlined, EllipsisOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Button, ConfigProvider, Dropdown, Tooltip } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { compactDropdownTheme } from '@core/app/constants/antd-config';
import type { CanvasRecord } from '@core/app/svgedit/canvases/constants';
import menuStyles from '@core/app/widgets/ContextMenu.module.scss';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';

import styles from './CanvasesPanel.module.scss';
import { setCanvasRowVisible, useCanvasThumbnailStore } from './thumbnails/thumbnailService';

export interface CanvasRowDropProps {
  onDragEnd: () => void;
  onDragOver: (e: React.DragEvent<HTMLLIElement>) => void;
  onDragStart: (e: React.DragEvent<HTMLLIElement>) => void;
  onDrop: (e: React.DragEvent<HTMLLIElement>) => void;
}

export interface CanvasRowProps {
  /** the bed's picture box inside the 56 px tile, shared by every row */
  bedSize: { height: number; width: number };
  canvas: CanvasRecord;
  /** where a dragged canvas would land relative to this row */
  dropEdge?: 'after' | 'before' | null;
  dropProps?: CanvasRowDropProps;
  getMenuItems: (canvas: CanvasRecord) => MenuProps['items'];
  isActive: boolean;
  /** whether the row takes the list's single Tab stop */
  isFocusTarget: boolean;
  isRenaming: boolean;
  onActivate: (canvasId: string) => void;
  onFocus: (canvasId: string) => void;
  onMenuOpenChange?: (open: boolean) => void;
  onRenameCancel: () => void;
  onRenameCommit: (canvasId: string, name: string) => null | string;
  onRowKeyDown: (e: KeyboardEvent<HTMLButtonElement>, canvasId: string) => void;
  ref?: Ref<HTMLButtonElement>;
}

/** Reports to the picture service whether the row is on screen, so rows scrolled away render nothing */
const useRowVisibility = (canvasId: string, elementRef: React.RefObject<HTMLLIElement | null>): void => {
  useEffect(() => {
    const element = elementRef.current;

    if (!element) return undefined;

    if (typeof IntersectionObserver === 'undefined') {
      setCanvasRowVisible(canvasId, true);

      return () => setCanvasRowVisible(canvasId, false);
    }

    let isVisible = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting === isVisible) return;

      isVisible = entry.isIntersecting;
      setCanvasRowVisible(canvasId, isVisible);
    });

    observer.observe(element);

    return () => {
      observer.disconnect();

      if (isVisible) setCanvasRowVisible(canvasId, false);
    };
  }, [canvasId, elementRef]);
};

const RenameInput = ({
  initialName,
  onCancel,
  onCommit,
}: {
  initialName: string;
  onCancel: () => void;
  onCommit: (name: string) => null | string;
}): ReactNode => {
  const lang = useI18n().beambox.right_panel.canvas_panel;
  const [value, setValue] = useState(initialName);
  const [error, setError] = useState<null | string>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isDone = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const commit = () => {
    if (isDone.current) return;

    const message = onCommit(value);

    if (message) setError(message);
    else isDone.current = true;
  };

  return (
    <span className={styles['rename']}>
      <input
        aria-describedby={error ? 'canvas-rename-error' : undefined}
        aria-invalid={Boolean(error)}
        aria-label={lang.rename}
        className={styles['rename-input']}
        onBlur={() => {
          // leaving the field with an invalid name keeps the previous name, as Escape does
          if (isDone.current) return;

          if (onCommit(value)) onCancel();

          isDone.current = true;
        }}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();

          if (e.nativeEvent.isComposing) return;

          if (e.key === 'Enter') {
            // Commit restores focus to the row button. Do not activate it with the same Enter.
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            isDone.current = true;
            onCancel();
          }
        }}
        ref={inputRef}
        value={value}
      />
      {error && (
        <span className={styles['rename-error']} id="canvas-rename-error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
};

const CanvasThumbnail = ({
  bedSize,
  canvasId,
}: {
  bedSize: { height: number; width: number };
  canvasId: string;
}): ReactNode => {
  const thumbnail = useCanvasThumbnailStore((state) => state.thumbnails[canvasId]);
  const status = thumbnail?.status ?? 'loading';

  return (
    <span aria-hidden className={styles.tile}>
      <span className={classNames(styles.bed, styles[status])} style={bedSize}>
        {status === 'ready' && thumbnail?.url && <img alt="" draggable={false} src={thumbnail.url} />}
      </span>
    </span>
  );
};

/**
 * One canvas: its picture, its name and, when it is the one being edited, a check. The row itself
 * is a button that shows the canvas; its actions sit in the "…" menu that appears on hover/focus.
 */
const CanvasRow = ({
  bedSize,
  canvas,
  dropEdge,
  dropProps,
  getMenuItems,
  isActive,
  isFocusTarget,
  isRenaming,
  onActivate,
  onFocus,
  onMenuOpenChange,
  onRenameCancel,
  onRenameCommit,
  onRowKeyDown,
  ref,
}: CanvasRowProps): ReactNode => {
  const lang = useI18n().beambox.right_panel.canvas_panel;
  const rowRef = useRef<HTMLLIElement>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const thumbnailStatus = useCanvasThumbnailStore((state) => state.thumbnails[canvas.id]?.status);
  const menuLabel = sprintf(lang.actions_for_canvas, canvas.name);

  useRowVisibility(canvas.id, rowRef);
  useEffect(() => (isMenuOpen ? shortcuts.enterScope() : undefined), [isMenuOpen]);

  return (
    <li
      className={classNames(styles.row, {
        [styles.active]: isActive,
        [styles['drop-after']]: dropEdge === 'after',
        [styles['drop-before']]: dropEdge === 'before',
        [styles['menu-open']]: isMenuOpen,
      })}
      data-canvas-id={canvas.id}
      draggable={!isRenaming && Boolean(dropProps)}
      ref={rowRef}
      {...dropProps}
    >
      <button
        aria-current={isActive ? 'true' : undefined}
        className={styles.main}
        onClick={() => onActivate(canvas.id)}
        onFocus={() => onFocus(canvas.id)}
        onKeyDown={(e) => onRowKeyDown(e, canvas.id)}
        ref={ref}
        tabIndex={isFocusTarget ? 0 : -1}
        title={canvas.name}
        type="button"
      >
        <CanvasThumbnail bedSize={bedSize} canvasId={canvas.id} />
        <span className={styles.text}>
          {isRenaming ? null : <span className={styles.name}>{canvas.name}</span>}
          {thumbnailStatus === 'failed' && !isRenaming && (
            <span className={styles.note}>{lang.preview_unavailable}</span>
          )}
          {isActive && <span className={styles['visually-hidden']}>{lang.editing}</span>}
        </span>
        {isActive && (
          <Tooltip title={lang.editing}>
            <CheckOutlined aria-hidden className={styles.check} />
          </Tooltip>
        )}
      </button>
      {isRenaming && (
        <RenameInput
          initialName={canvas.name}
          onCancel={onRenameCancel}
          onCommit={(name) => onRenameCommit(canvas.id, name)}
        />
      )}
      {!isRenaming && (
        <div className={styles.menu}>
          <ConfigProvider theme={compactDropdownTheme}>
            <Dropdown
              autoFocus
              menu={{ items: isMenuOpen ? getMenuItems(canvas) : [], rootClassName: menuStyles.commands }}
              onOpenChange={(open) => {
                setIsMenuOpen(open);
                onMenuOpenChange?.(open);
              }}
              open={isMenuOpen}
              placement="bottomRight"
              rootClassName={menuStyles.commands}
              trigger={['click']}
            >
              <Tooltip title={isMenuOpen ? null : menuLabel}>
                <Button
                  aria-expanded={isMenuOpen}
                  aria-haspopup="menu"
                  aria-label={menuLabel}
                  className={styles['menu-button']}
                  icon={<EllipsisOutlined />}
                  size="small"
                  type="text"
                />
              </Tooltip>
            </Dropdown>
          </ConfigProvider>
        </div>
      )}
    </li>
  );
};

export default CanvasRow;

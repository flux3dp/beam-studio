import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { flushSync } from 'react-dom';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import shortcuts from '@core/helpers/shortcuts';
import { isMac } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './ObjectList.module.scss';
import type { DropTarget } from './reorder';
import { useObjectListStore } from './store';
import type { MenuItems } from './TreeRows';
import { LayerHeading, ObjectItem } from './TreeRows';
import type { ObjectRow, Row } from './types';
import type { RevealRequest } from './useObjectListModel';
import useRowDrag from './useRowDrag';

/** Rows kept mounted beyond each edge of the viewport */
const OVERSCAN = 4;
/** Viewport assumed before the first measurement (and where layout is unavailable) */
const FALLBACK_VIEWPORT = 480;
/** The rows' top inset inside the scroller (`.spacer` margin in ObjectList.module.scss) */
const LIST_INSET = 4;

export interface ActivateOptions {
  /** Where a range starts when no anchor was set yet (Shift+Arrow from the focused row) */
  fallbackAnchorKey?: null | string;
  isRange: boolean;
  isToggle: boolean;
}

export interface ObjectTreeProps {
  canDrag: (row: ObjectRow) => boolean;
  canDrop: (row: ObjectRow, target: DropTarget) => boolean;
  canRename: (row: ObjectRow) => boolean;
  /** The row's actions menu (Rename is handled here; the rest go to onMenuAction) */
  getMenuItems: (row: ObjectRow) => MenuItems;
  /** Rows have an actions menu (not on the phone picker) */
  hasMenus?: boolean;
  isSearching: boolean;
  label: string;
  onActivate: (row: ObjectRow, options: ActivateOptions) => void;
  onDragStart: (row: ObjectRow) => void;
  onDrop: (row: ObjectRow, target: DropTarget) => void;
  /** Escape with focus in the list (and nothing inside it to cancel first) */
  onEscape?: () => void;
  onMenuAction: (row: ObjectRow, key: string) => void;
  /** Commit a name typed into the row */
  onRename: (row: ObjectRow, value: string) => void;
  ref?: React.Ref<HTMLDivElement>;
  reveal: null | RevealRequest;
  rowHeight: number;
  rows: Row[];
  selectedKeys: ReadonlySet<string>;
}

const isToggleModifier = (event: React.KeyboardEvent | React.MouseEvent): boolean =>
  isMac() ? event.metaKey : event.ctrlKey;

const matchesFocusVisible = (element: Element): boolean => {
  try {
    return element.matches(':focus-visible');
  } catch {
    return false;
  }
};

/**
 * The list's one keyboard stop: a multi-select tree over a flat, virtualised sequence of layer
 * headings and objects. Only the rows in view (plus a few, plus the focused one) are mounted;
 * every row has the same height, so positions are arithmetic and scrolling costs the visible window.
 */
const ObjectTree = ({
  canDrag,
  canDrop,
  canRename,
  getMenuItems,
  hasMenus = true,
  isSearching,
  label,
  onActivate,
  onDragStart,
  onDrop,
  onEscape,
  onMenuAction,
  onRename,
  ref,
  reveal,
  rowHeight,
  rows,
  selectedKeys,
}: ObjectTreeProps): React.JSX.Element => {
  const { object_list: t } = useI18n();
  const baseId = useId();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(0);
  const [isKeyboard, setIsKeyboard] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const [menuKey, setMenuKey] = useState<null | string>(null);
  const [renamingKey, setRenamingKey] = useState<null | string>(null);
  const focusKey = useObjectListStore((state) => state.focusKey);
  const setFocusKey = useObjectListStore((state) => state.setFocusKey);
  const toggleLayer = useObjectListStore((state) => state.toggleLayer);
  const indexByKey = useMemo(() => {
    const indices = new Map<string, number>();

    rows.forEach((row, index) => indices.set(row.key, index));

    return indices;
  }, [rows]);
  const menuIndex = menuKey === null ? -1 : (indexByKey.get(menuKey) ?? -1);
  const renamingIndex = renamingKey === null ? -1 : (indexByKey.get(renamingKey) ?? -1);
  const lastFocusIndex = useRef(0);
  const keyedIndex = focusKey === null ? -1 : (indexByKey.get(focusKey) ?? -1);
  // a focused row that went away (deleted, filtered out, collapsed) hands focus to the row now in its place
  const focusIndex =
    keyedIndex >= 0 ? keyedIndex : hasFocus && rows.length > 0 ? Math.min(lastFocusIndex.current, rows.length - 1) : -1;

  if (focusIndex >= 0) lastFocusIndex.current = focusIndex;

  const rowId = (key: string) => `${baseId}-${key}`;

  const setRefs = useCallback(
    (element: HTMLDivElement | null) => {
      scrollerRef.current = element;

      if (typeof ref === 'function') ref(element);
      else if (ref) (ref as React.RefObject<HTMLDivElement | null>).current = element;
    },
    [ref],
  );

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;

    if (!scroller) return undefined;

    setViewport(scroller.clientHeight);

    if (typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(() => setViewport(scroller.clientHeight));

    observer.observe(scroller);

    return () => observer.disconnect();
  }, []);

  /** Scroll just enough to show the row (nothing when it is already in full view) */
  const scrollToIndex = useCallback(
    (index: number) => {
      const scroller = scrollerRef.current;

      if (!scroller || index < 0) return;

      const height = scroller.clientHeight || viewport || FALLBACK_VIEWPORT;
      const top = LIST_INSET + index * rowHeight;
      const bottom = top + rowHeight;
      let next = scroller.scrollTop;

      if (top < next) next = top;
      else if (bottom > next + height) next = bottom - height;

      if (next !== scroller.scrollTop) {
        scroller.scrollTop = next;
        setScrollTop(next);
      }
    },
    [rowHeight, viewport],
  );

  // a newly focused row (keyboard, click, or the panel opening by keyboard) is brought into view
  const scrolledFocusKey = useRef<null | string>(null);

  useLayoutEffect(() => {
    if (focusKey === null || keyedIndex < 0 || scrolledFocusKey.current === focusKey) return;

    scrolledFocusKey.current = focusKey;
    scrollToIndex(keyedIndex);
  }, [focusKey, keyedIndex, scrollToIndex]);

  // a reveal scrolls its row just into view once it is in the sequence
  const handledReveal = useRef(0);

  useLayoutEffect(() => {
    if (!reveal || reveal.nonce === handledReveal.current) return;

    const index = indexByKey.get(reveal.key);

    if (index === undefined) return;

    handledReveal.current = reveal.nonce;
    scrollToIndex(index);
  }, [indexByKey, reveal, scrollToIndex]);

  // a search starts at the top; clearing it returns to where the list was
  // A zero-result search unmounts the tree. It can remount directly with the full list.
  const wasSearching = useRef(isSearching || useObjectListStore.getState().savedScrollTop !== null);

  useLayoutEffect(() => {
    if (wasSearching.current === isSearching) return;

    wasSearching.current = isSearching;

    const scroller = scrollerRef.current;
    const next = isSearching ? 0 : (useObjectListStore.getState().takeSavedScrollTop() ?? scroller?.scrollTop ?? 0);

    if (scroller) scroller.scrollTop = next;

    setScrollTop(next);
  }, [isSearching, rows]);

  useEffect(() => (menuKey !== null ? shortcuts.enterScope() : undefined), [menuKey]);

  // a row that went away (deleted, filtered out, another document) takes its menu or name field with it
  useEffect(() => {
    if (menuKey !== null && menuIndex < 0) setMenuKey(null);

    if (renamingKey !== null && renamingIndex < 0) setRenamingKey(null);
  }, [menuIndex, menuKey, renamingIndex, renamingKey]);

  const focusTree = useCallback(() => scrollerRef.current?.focus({ preventScroll: true }), []);

  const onMenuOpenChange = useCallback(
    (row: ObjectRow, isOpen: boolean) => {
      setMenuKey(isOpen ? row.key : null);

      if (isOpen) {
        setFocusKey(row.key);

        return;
      }

      // back to the list when the menu took focus (keyboard), not when a click elsewhere closed it
      setTimeout(() => {
        const active = document.activeElement;

        if (!active || active === document.body || active.closest('.ant-dropdown')) focusTree();
      });
    },
    [focusTree, setFocusKey],
  );

  const onRenameStart = useCallback(
    (row: ObjectRow) => {
      setMenuKey(null);
      setFocusKey(row.key);
      setRenamingKey(row.key);
    },
    [setFocusKey],
  );

  const handleMenuAction = useCallback(
    (row: ObjectRow, key: string) => {
      setMenuKey(null);

      if (key === 'rename') {
        onRenameStart(row);
      } else {
        onMenuAction(row, key);
        focusTree();
      }
    },
    [focusTree, onMenuAction, onRenameStart],
  );

  const onRenameEnd = useCallback(
    (row: ObjectRow, value: null | string) => {
      setRenamingKey(null);

      if (value !== null) onRename(row, value);

      focusTree();
    },
    [focusTree, onRename],
  );

  const { dragView, startDrag } = useRowDrag({
    canDrop,
    inset: LIST_INSET,
    onDrop: (row, target) => {
      onDrop(row, target);
      focusTree();
    },
    onStart: onDragStart,
    rowHeight,
    rows,
    scrollerRef,
  });
  const dragIndex = dragView ? (indexByKey.get(dragView.key) ?? -1) : -1;
  const dropLayer = dragView?.target ? rows[indexByKey.get(dragView.target.layerKey) ?? -1] : undefined;
  const dragRow = dragIndex >= 0 ? rows[dragIndex] : undefined;
  const dropLabel =
    dropLayer?.kind === 'layer'
      ? dragRow?.kind === 'object' && dragRow.layer.key !== dropLayer.key
        ? sprintf(t.move_to_layer, { name: dropLayer.layer.displayName })
        : dropLayer.layer.displayName
      : null;

  const moveFocus = (index: number): null | Row => {
    if (rows.length === 0) return null;

    const clamped = Math.max(0, Math.min(rows.length - 1, index));
    const row = rows[clamped];

    setFocusKey(row.key);
    scrollToIndex(clamped);

    return row;
  };

  const activateObject = (row: ObjectRow, options: ActivateOptions) => {
    if (row.protection) return;

    onActivate(row, options);
  };

  const onPointerActivate = useCallback(
    (row: Row, event: React.MouseEvent) => {
      setIsKeyboard(false);
      setFocusKey(row.key);

      if (row.kind === 'layer') {
        toggleLayer(row.key);

        return;
      }

      if (row.protection) return;

      onActivate(row, { isRange: event.shiftKey, isToggle: isToggleModifier(event) });
    },
    [onActivate, setFocusKey, toggleLayer],
  );

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;

    const current = focusIndex >= 0 ? rows[focusIndex] : null;
    const isToggle = isToggleModifier(event);
    const page = Math.max(1, Math.floor((scrollerRef.current?.clientHeight || FALLBACK_VIEWPORT) / rowHeight) - 1);
    const step = (delta: number) => {
      const from = focusIndex < 0 ? (delta > 0 ? -1 : rows.length) : focusIndex;
      const target = moveFocus(from + delta);

      if (event.shiftKey && target?.kind === 'object') {
        activateObject(target, {
          fallbackAnchorKey: current?.kind === 'object' ? current.key : null,
          isRange: true,
          isToggle,
        });
      }
    };

    // Alt+Up/Down restack the focused object one step, like the row menu's Move forward/backward
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      if (current?.kind === 'object') onMenuAction(current, event.key === 'ArrowUp' ? 'forward' : 'backward');

      setIsKeyboard(true);
      event.preventDefault();
      event.stopPropagation();

      return;
    }

    const isHandled = match(event.key)
      .with('ArrowDown', () => {
        step(1);

        return true;
      })
      .with('ArrowUp', () => {
        step(-1);

        return true;
      })
      .with('PageDown', () => {
        step(page);

        return true;
      })
      .with('PageUp', () => {
        step(-page);

        return true;
      })
      .with('Home', () => {
        moveFocus(0);

        return true;
      })
      .with('End', () => {
        moveFocus(rows.length - 1);

        return true;
      })
      .with('ArrowRight', () => {
        if (current?.kind !== 'layer') return current !== null;

        if (!current.expanded) toggleLayer(current.key, true);
        else if (rows[focusIndex + 1]?.kind === 'object') moveFocus(focusIndex + 1);

        return true;
      })
      .with('ArrowLeft', () => {
        if (!current) return false;

        if (current.kind === 'layer') {
          if (current.expanded) toggleLayer(current.key, false);
        } else {
          moveFocus(indexByKey.get(current.layer.key) ?? focusIndex);
        }

        return true;
      })
      .with(' ', 'Enter', () => {
        if (!current) return false;

        if (current.kind === 'layer') toggleLayer(current.key);
        else activateObject(current, { isRange: event.shiftKey, isToggle });

        return true;
      })
      .with('ContextMenu', 'F10', () => {
        if (event.key === 'F10' && !event.shiftKey) return false;

        if (current?.kind !== 'object' || current.protection || !hasMenus) return current !== null;

        setMenuKey(current.key);

        return true;
      })
      .with('Escape', () => {
        if (!onEscape) return false;

        onEscape();

        return true;
      })
      .otherwise(() => false);

    if (isHandled) {
      setIsKeyboard(true);
      event.preventDefault();
      // arrows, Space and Escape mean something to the canvas too: the list keeps them while it has focus
      event.stopPropagation();
    }
  };

  const height = viewport || FALLBACK_VIEWPORT;
  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN);
  const last = Math.min(rows.length - 1, Math.ceil((scrollTop + height) / rowHeight) + OVERSCAN);
  const mounted: number[] = [];

  for (let index = first; index <= last; index += 1) mounted.push(index);

  // the active descendant, an open menu and a name being typed stay mounted wherever they scrolled to
  [focusIndex, menuIndex, renamingIndex, dragIndex].forEach((index) => {
    if (index >= 0 && (index < first || index > last) && !mounted.includes(index)) mounted.push(index);
  });

  return (
    <div
      aria-activedescendant={hasFocus && focusIndex >= 0 ? rowId(rows[focusIndex].key) : undefined}
      aria-label={label}
      aria-multiselectable
      className={styles.tree}
      data-dragging={dragView?.isActive || undefined}
      data-keyboard={isKeyboard || undefined}
      onBlur={(event) => {
        if (event.target === event.currentTarget) setHasFocus(false);
      }}
      onFocus={(event) => {
        if (event.target !== event.currentTarget) return;

        setHasFocus(true);

        if (matchesFocusVisible(event.currentTarget)) setIsKeyboard(true);

        // first visit: start on the first selected row, or the top
        if (useObjectListStore.getState().focusKey === null && rows.length > 0) {
          const firstSelected = rows.findIndex((row) => selectedKeys.has(row.key));

          moveFocus(Math.max(firstSelected, 0));
        }
      }}
      onKeyDown={handleKeyDown}
      onPointerDown={() => setIsKeyboard(false)}
      onScroll={(event) => {
        const next = event.currentTarget.scrollTop;

        // A scrollbar jump can skip the entire mounted window. Commit those rows before paint;
        // small wheel and touch movements can use the overscan while React schedules the update.
        if (Math.abs(next - scrollTop) > OVERSCAN * rowHeight) flushSync(() => setScrollTop(next));
        else setScrollTop(next);
      }}
      ref={setRefs}
      role="tree"
      tabIndex={0}
    >
      <div className={styles.spacer} role="presentation" style={{ height: rows.length * rowHeight }}>
        {mounted.map((index) => {
          const row = rows[index];
          const isFocused = hasFocus && index === focusIndex;

          return row.kind === 'layer' ? (
            <LayerHeading
              id={rowId(row.key)}
              isFocused={isFocused}
              key={row.key}
              onPointerActivate={onPointerActivate}
              row={row}
              rowHeight={rowHeight}
              top={index * rowHeight}
            />
          ) : (
            <ObjectItem
              canDrag={canDrag(row)}
              canRename={canRename(row)}
              hasMenu={hasMenus}
              id={rowId(row.key)}
              isDragged={Boolean(dragView?.isActive) && index === dragIndex}
              isFocused={isFocused}
              isMenuOpen={index === menuIndex}
              isRenaming={index === renamingIndex}
              isSelected={selectedKeys.has(row.key)}
              key={row.key}
              menuItems={index === menuIndex ? getMenuItems(row) : null}
              onGripPointerDown={startDrag}
              onMenuAction={handleMenuAction}
              onMenuOpenChange={onMenuOpenChange}
              onPointerActivate={onPointerActivate}
              onRenameEnd={onRenameEnd}
              onRenameStart={onRenameStart}
              row={row}
              rowHeight={rowHeight}
              top={index * rowHeight}
            />
          );
        })}
        {dragView?.indicatorTop !== null && dragView?.indicatorTop !== undefined && (
          <div aria-hidden="true" className={styles.dropLine} style={{ top: dragView.indicatorTop }}>
            {dropLabel && <span className={styles.dropLabel}>{dropLabel}</span>}
          </div>
        )}
      </div>
    </div>
  );
};

export default ObjectTree;

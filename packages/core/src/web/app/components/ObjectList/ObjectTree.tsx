import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { match } from 'ts-pattern';

import { isMac } from '@core/helpers/system-helper';

import styles from './ObjectList.module.scss';
import { useObjectListStore } from './store';
import type { MenuItems } from './TreeRows';
import { LayerHeading, ObjectItem } from './TreeRows';
import type { ObjectRow, Row } from './types';
import type { RevealRequest } from './useObjectListModel';

/** Rows kept mounted beyond each edge of the viewport */
const OVERSCAN = 4;
/** Viewport assumed before the first measurement (and where layout is unavailable) */
const FALLBACK_VIEWPORT = 480;

export interface ActivateOptions {
  /** Where a range starts when no anchor was set yet (Shift+Arrow from the focused row) */
  fallbackAnchorKey?: null | string;
  isRange: boolean;
  isToggle: boolean;
}

export interface ObjectTreeProps {
  canRename: (row: ObjectRow) => boolean;
  /** The row's actions menu (Rename is handled here; the rest go to onMenuAction) */
  getMenuItems: (row: ObjectRow) => MenuItems;
  isSearching: boolean;
  label: string;
  onActivate: (row: ObjectRow, options: ActivateOptions) => void;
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
  canRename,
  getMenuItems,
  isSearching,
  label,
  onActivate,
  onEscape,
  onMenuAction,
  onRename,
  ref,
  reveal,
  rowHeight,
  rows,
  selectedKeys,
}: ObjectTreeProps): React.JSX.Element => {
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
  const indexByKey = useMemo(() => new Map(rows.map((row, index) => [row.key, index])), [rows]);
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
      const top = index * rowHeight;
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
  const wasSearching = useRef(isSearching);

  useLayoutEffect(() => {
    if (wasSearching.current === isSearching) return;

    wasSearching.current = isSearching;

    const scroller = scrollerRef.current;
    const next = isSearching ? 0 : (useObjectListStore.getState().takeSavedScrollTop() ?? scroller?.scrollTop ?? 0);

    if (scroller) scroller.scrollTop = next;

    setScrollTop(next);
  }, [isSearching, rows]);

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

  const moveFocus = (index: number): null | Row => {
    if (rows.length === 0) return null;

    const row = rows[Math.max(0, Math.min(rows.length - 1, index))];

    setFocusKey(row.key);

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

        if (current?.kind !== 'object' || current.protection) return current !== null;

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
  [focusIndex, menuIndex, renamingIndex].forEach((index) => {
    if (index >= 0 && (index < first || index > last) && !mounted.includes(index)) mounted.push(index);
  });

  return (
    <div
      aria-activedescendant={hasFocus && focusIndex >= 0 ? rowId(rows[focusIndex].key) : undefined}
      aria-label={label}
      aria-multiselectable
      className={styles.tree}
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
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      ref={setRefs}
      role="tree"
      tabIndex={0}
    >
      <div className={styles.spacer} role="presentation" style={{ height: rows.length * rowHeight }}>
        {mounted.map((index) => {
          const row = rows[index];
          const style: React.CSSProperties = { height: rowHeight, top: index * rowHeight };
          const isFocused = hasFocus && index === focusIndex;

          return row.kind === 'layer' ? (
            <LayerHeading
              id={rowId(row.key)}
              isFocused={isFocused}
              key={row.key}
              onPointerActivate={onPointerActivate}
              row={row}
              style={style}
            />
          ) : (
            <ObjectItem
              canRename={canRename(row)}
              id={rowId(row.key)}
              isFocused={isFocused}
              isMenuOpen={index === menuIndex}
              isRenaming={index === renamingIndex}
              isSelected={selectedKeys.has(row.key)}
              key={row.key}
              menuItems={index === menuIndex ? getMenuItems(row) : null}
              onMenuAction={handleMenuAction}
              onMenuOpenChange={onMenuOpenChange}
              onPointerActivate={onPointerActivate}
              onRenameEnd={onRenameEnd}
              onRenameStart={onRenameStart}
              row={row}
              style={style}
            />
          );
        })}
      </div>
    </div>
  );
};

export default ObjectTree;

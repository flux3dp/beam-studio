import React, { memo, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { CheckOutlined, EyeInvisibleOutlined, LockOutlined, RightOutlined } from '@ant-design/icons';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import LayerPanelIcons from '@core/app/icons/layer-panel/LayerPanelIcons';
import { isMac } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './ObjectList.module.scss';
import { useObjectListStore } from './store';
import TypeGlyph from './TypeGlyph';
import type { LayerRow, ObjectRow, ProtectionReason, Row } from './types';
import useObjectCount from './useObjectCount';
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
  isSearching: boolean;
  label: string;
  onActivate: (row: ObjectRow, options: ActivateOptions) => void;
  /** Escape with focus in the list (and nothing inside it to cancel first) */
  onEscape?: () => void;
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

interface RowProps<T extends Row> {
  id: string;
  isFocused: boolean;
  onPointerActivate: (row: T, event: React.MouseEvent) => void;
  row: T;
  style: React.CSSProperties;
}

const LayerHeading = memo(({ id, isFocused, onPointerActivate, row, style }: RowProps<LayerRow>) => {
  const { object_list: t } = useI18n();
  const objectCount = useObjectCount();
  const { layer } = row;
  const count = row.matchCount;
  const statuses = [layer.isHidden && t.layer_hidden, layer.isLocked && t.layer_locked].filter(Boolean);
  const label = [sprintf(t.layer_summary, { name: layer.name, objects: objectCount(count) }), ...statuses].join(', ');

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
      style={style}
    >
      <RightOutlined className={classNames(styles.chevron, { [styles.open]: row.expanded })} />
      {layer.isFullColor ? (
        <LayerPanelIcons.FullColor className={styles.fullColor} />
      ) : (
        <span className={styles.swatch} style={{ backgroundColor: layer.color }} />
      )}
      <span className={classNames(styles.name, { [styles.muted]: layer.isHidden })} title={layer.name}>
        {layer.name}
      </span>
      <span className={styles.badges}>
        {layer.isHidden && <EyeInvisibleOutlined className={styles.status} />}
        {layer.isLocked && <LockOutlined className={styles.status} />}
      </span>
      <span className={styles.count}>{count}</span>
    </div>
  );
});

interface ObjectItemProps extends RowProps<ObjectRow> {
  isSelected: boolean;
}

const ObjectItem = memo(({ id, isFocused, isSelected, onPointerActivate, row, style }: ObjectItemProps) => {
  const objectCount = useObjectCount();
  const protectionLabel = useProtectionLabel();
  const { entry, layer, protection } = row;
  const reason = protection ? protectionLabel(protection) : null;
  const shownLabel = entry.suffix ? `${entry.label} ${entry.suffix}` : entry.label;
  const members = entry.memberCount === null ? null : objectCount(entry.memberCount);
  const details = [entry.label === entry.typeLabel ? null : entry.typeLabel, members, layer.name, reason].filter(
    Boolean,
  );
  // the glyph takes the layer colour; a full-colour (printing) layer has none, so it stays neutral
  const color = layer.isFullColor ? undefined : layer.color;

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
        [styles.focused]: isFocused,
        [styles.selected]: isSelected,
      })}
      data-key={row.key}
      id={id}
      onClick={(event) => onPointerActivate(row, event)}
      role="treeitem"
      style={style}
      title={[shownLabel, details.join(' · ')].join(' — ')}
    >
      <span aria-hidden="true" />
      <span className={styles.glyph} style={color ? { color } : undefined}>
        <TypeGlyph kind={entry.glyph} />
      </span>
      <span className={styles.label}>
        <span className={styles.text}>{entry.label}</span>
        {entry.suffix && <span className={styles.suffix}>{entry.suffix}</span>}
      </span>
      {entry.memberCount !== null ? <span className={styles.count}>{entry.memberCount}</span> : <span />}
      <span className={styles.end}>
        {protection === 'layer-locked' && <LockOutlined className={styles.status} />}
        {(protection === 'layer-hidden' || protection === 'object-hidden') && (
          <EyeInvisibleOutlined className={styles.status} />
        )}
        {!protection && isSelected && <CheckOutlined className={styles.check} />}
      </span>
    </div>
  );
});

/**
 * The list's one keyboard stop: a multi-select tree over a flat, virtualised sequence of layer
 * headings and objects. Only the rows in view (plus a few, plus the focused one) are mounted;
 * every row has the same height, so positions are arithmetic and scrolling costs the visible window.
 */
const ObjectTree = ({
  isSearching,
  label,
  onActivate,
  onEscape,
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
  const focusKey = useObjectListStore((state) => state.focusKey);
  const setFocusKey = useObjectListStore((state) => state.setFocusKey);
  const toggleLayer = useObjectListStore((state) => state.toggleLayer);
  const indexByKey = useMemo(() => new Map(rows.map((row, index) => [row.key, index])), [rows]);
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

  // the active descendant stays mounted wherever it scrolled to
  if (focusIndex >= 0 && (focusIndex < first || focusIndex > last)) mounted.push(focusIndex);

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
              id={rowId(row.key)}
              isFocused={isFocused}
              isSelected={selectedKeys.has(row.key)}
              key={row.key}
              onPointerActivate={onPointerActivate}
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

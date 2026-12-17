import React, { useCallback, useRef } from 'react';

import { SearchOutlined } from '@ant-design/icons';
import { Button, Input } from 'antd';
import { sprintf } from 'sprintf-js';

import { instanceSelector } from '@core/app/svgedit/symbolDef/constants';
import { confirmPrintingBoundary } from '@core/helpers/layer/layer-helper';
import { isMac } from '@core/helpers/system-helper';
import useI18n from '@core/helpers/useI18n';

import { canRename, renameObject } from './commands';
import styles from './ObjectList.module.scss';
import type { ActivateOptions } from './ObjectTree';
import ObjectTree from './ObjectTree';
import { getSessionKey } from './projection';
import type { DropTarget } from './reorder';
import { getStepTarget, moveAcrossLayers, moveSymbolAcrossLayers, planMove, restack } from './reorder';
import { getProtection, getRange } from './rows';
import { getScopeKey } from './scope';
import { applySelection } from './selection';
import { getStackSteps, moveStack, stackItem } from './stack';
import { useObjectListStore } from './store';
import type { MenuItems } from './TreeRows';
import type { ObjectEntry, ObjectRow } from './types';
import type { ObjectListModel } from './useObjectListModel';

export interface ObjectListContentProps {
  model: ObjectListModel;
  /** Escape from the list or an empty search: close the surface */
  onEscape?: () => void;
  /** After the list changed the selection (the phone sheet dismisses itself) */
  onSelected?: () => void;
  rowHeight: number;
  treeRef?: React.RefObject<HTMLDivElement | null>;
  /**
   * `panel`: the desktop and tablet panel, with ranges, toggles, naming and moving. `sheet`: the
   * phone picker, browsing and single selection only.
   */
  variant?: 'panel' | 'sheet';
}

/** Search, status and the tree: the part the desktop panel and the phone sheet share */
const ObjectListContent = ({
  model,
  onEscape,
  onSelected,
  rowHeight,
  treeRef: externalTreeRef,
  variant = 'panel',
}: ObjectListContentProps): React.JSX.Element => {
  const isSheet = variant === 'sheet';
  const { object_list: t } = useI18n();
  const ownTreeRef = useRef<HTMLDivElement | null>(null);
  const treeRef = externalTreeRef ?? ownTreeRef;
  const setQuery = useObjectListStore((state) => state.setQuery);
  const {
    hiddenSelectedCount,
    isSearching,
    matchCount,
    noteListSelection,
    projection,
    query,
    requestReveal,
    reveal,
    rows,
    selectedKeys,
  } = model;
  const clearSearch = useCallback(() => setQuery(''), [setQuery]);

  const onActivate = useCallback(
    (row: ObjectRow, options: ActivateOptions) => {
      // the phone picks one object at a time
      const { fallbackAnchorKey, isRange, isToggle }: ActivateOptions = isSheet
        ? { isRange: false, isToggle: false }
        : options;
      const store = useObjectListStore.getState();
      const isListed = (key?: null | string): key is string =>
        isRange && Boolean(key) && rows.some((item) => item.key === key);
      const anchor = isListed(store.anchorKey)
        ? store.anchorKey
        : isListed(fallbackAnchorKey)
          ? fallbackAnchorKey
          : null;
      const current = isToggle
        ? [...selectedKeys]
            .map((key) => projection.byKey.get(key))
            .filter((entry): entry is ObjectEntry => Boolean(entry))
        : [];
      let next: ObjectEntry[];

      if (isRange && anchor) {
        const range = getRange(rows, anchor, row.key) ?? [row.entry];

        next = isToggle ? [...new Set([...current, ...range])] : range;
      } else if (isToggle) {
        next = selectedKeys.has(row.key) ? current.filter(({ key }) => key !== row.key) : [...current, row.entry];
      } else {
        next = [row.entry];
      }

      // a range keeps its anchor (Shift+Arrow from no anchor adopts the row it started on); anything else starts a new one
      if (!isRange || !anchor) store.setAnchorKey(row.key);
      else if (store.anchorKey !== anchor) store.setAnchorKey(anchor);

      const editable = next.filter((entry) => {
        const layer = projection.layerByKey.get(entry.layerKey);

        return layer && !getProtection(layer, entry);
      });

      noteListSelection(editable);

      if (applySelection(editable.map(({ element }) => element))) onSelected?.();
    },
    [isSheet, noteListSelection, onSelected, projection, rows, selectedKeys],
  );

  /** The row's object, still in this document and still editable; null when the list went stale */
  const resolve = useCallback(
    (row: ObjectRow): null | ObjectEntry => {
      const entry = projection.byKey.get(row.key);
      const layer = entry && projection.layerByKey.get(entry.layerKey);

      if (!entry || !layer || entry.element !== row.entry.element || !entry.element.isConnected) return null;

      return getProtection(layer, entry) ? null : entry;
    },
    [projection],
  );

  const isRenameable = useCallback((row: ObjectRow) => !isSheet && !row.protection && canRename(row.entry), [isSheet]);

  // Dragging and moving to another layer still require a single object outside a search.
  const canReorder = useCallback(
    (row: ObjectRow) => !isSheet && !row.protection && !isSearching && selectedKeys.size <= 1,
    [isSearching, isSheet, selectedKeys],
  );

  const canDrop = useCallback(
    (row: ObjectRow, target: DropTarget) =>
      canReorder(row) && planMove(projection, row.entry, target, { allowCrossLayer: true }) !== null,
    [canReorder, projection],
  );

  // the document as the list last read it, for a move that waits on a confirmation
  const latestProjection = useRef(projection);

  latestProjection.current = projection;

  /**
   * Revalidated against the document as it is at the drop; anything stale or unchanged commits
   * nothing. Another layer may first ask about the printing boundary; the move is checked again after
   * the answer, and dropped if the document (or canvas) changed meanwhile.
   */
  const onDrop = useCallback(
    (row: ObjectRow, target: DropTarget) => {
      if (!canReorder(row)) return;

      const plan = planMove(projection, row.entry, target, { allowCrossLayer: true });

      if (!plan) return;

      if (!plan.isCrossLayer) {
        restack(plan);

        return;
      }

      const scope = getScopeKey();

      confirmPrintingBoundary([plan.source.group], plan.layer.name, () => {
        if (getScopeKey() !== scope) return;

        const confirmed = planMove(latestProjection.current, row.entry, target, { allowCrossLayer: true });

        if (!confirmed?.isCrossLayer || confirmed.layer.group !== plan.layer.group) return;

        const reveal = (element: SVGElement) => {
          const key = getSessionKey(element);

          noteListSelection([{ ...row.entry, element, key, layerKey: confirmed.layer.key }]);
          applySelection([element]);
          useObjectListStore.getState().expand([confirmed.layer.key]);
          requestReveal(key);
        };
        const { element } = confirmed;

        if (element.matches(instanceSelector) || element.querySelector(instanceSelector)) {
          void moveSymbolAcrossLayers(confirmed).then((replacement) => {
            if (replacement && getScopeKey() === scope) reveal(replacement);
          });
        } else if (moveAcrossLayers(confirmed)) {
          reveal(element);
        }
      });
    },
    [canReorder, noteListSelection, projection, requestReveal],
  );

  // a grip drags the row it belongs to: that row becomes the selection, as a click would make it
  const onDragStart = useCallback(
    (row: ObjectRow) => {
      if (!selectedKeys.has(row.key)) onActivate(row, { isRange: false, isToggle: false });
    },
    [onActivate, selectedKeys],
  );

  const getStep = useCallback(
    (row: ObjectRow, direction: -1 | 1) => {
      if (!canReorder(row)) return null;

      const target = getStepTarget(projection, row.entry, direction);

      return target && planMove(projection, row.entry, target, { allowCrossLayer: false }) ? target : null;
    },
    [canReorder, projection],
  );

  const getMenuItems = useCallback(
    (row: ObjectRow): MenuItems => {
      const alt = isMac() ? '⌥' : 'Alt+';
      const steps = getStackSteps(row);
      const stepItem = (key: 'backward' | 'forward', direction: -1 | 1, label: string) => ({
        extra: `${alt}${direction < 0 ? '↑' : '↓'}`,
        key,
        ...(steps ? stackItem(label, steps[key], t) : { disabled: !getStep(row, direction), label }),
      });
      // every other layer of this document, frontmost first; the object lands at its front
      const destinations = projection.layers
        .filter(({ key }) => key !== row.layer.key)
        .map((layer) => ({
          disabled: !canDrop(row, { anchorKey: null, layerKey: layer.key, position: 'top' }),
          key: `layer:${layer.key}`,
          label: <span className={styles.menuLayer}>{layer.displayName}</span>,
        }));

      return [
        { disabled: !isRenameable(row), key: 'rename', label: t.rename },
        { type: 'divider' },
        stepItem('forward', -1, t.move_forward),
        stepItem('backward', 1, t.move_backward),
        {
          children: destinations,
          disabled: !canReorder(row) || destinations.every(({ disabled }) => disabled),
          key: 'layers',
          label: t.move_to,
          popupClassName: styles.layerMenu,
        },
      ];
    },
    [canDrop, canReorder, getStep, isRenameable, projection, t],
  );

  const onMenuAction = useCallback(
    (row: ObjectRow, key: string) => {
      if (key.startsWith('layer:')) {
        onDrop(row, { anchorKey: null, layerKey: key.slice('layer:'.length), position: 'top' });

        return;
      }

      if (isSheet || isSearching || (key !== 'forward' && key !== 'backward')) return;

      const steps = getStackSteps(row);

      if (steps) {
        moveStack(steps[key]);

        return;
      }

      const target = getStep(row, key === 'forward' ? -1 : 1);

      if (target) onDrop(row, target);
    },
    [getStep, isSearching, isSheet, onDrop],
  );

  const onRename = useCallback(
    (row: ObjectRow, value: string) => {
      const entry = resolve(row);

      if (!entry || !canRename(entry)) return;

      // the fallback label left as it was is not a name
      if (!entry.name && value.trim() === entry.label) return;

      renameObject(entry.element, value);
    },
    [resolve],
  );

  const focusFirstMatch = () => {
    const firstObject = rows.find((row) => row.kind === 'object');

    if (firstObject) useObjectListStore.getState().setFocusKey(firstObject.key);

    treeRef.current?.focus();
  };

  const isEmptyDocument = projection.total === 0;
  const hasNoMatch = isSearching && matchCount === 0;

  return (
    <>
      <div className={styles.search}>
        <Input
          allowClear
          aria-label={t.search_placeholder}
          onChange={(event) => setQuery(event.target.value, treeRef.current?.scrollTop)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;

            if (event.key === 'Escape') {
              event.stopPropagation();
              event.preventDefault();

              if (query) clearSearch();
              else onEscape?.();
            } else if (event.key === 'ArrowDown' || event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
              focusFirstMatch();
            }
          }}
          placeholder={t.search_placeholder}
          prefix={<SearchOutlined className={styles.searchIcon} />}
          value={query}
        />
      </div>
      <div aria-live="polite" className={styles.status}>
        {isSearching && !hasNoMatch && (
          <span>{sprintf(t.match_count, { matched: matchCount, total: projection.total })}</span>
        )}
        {hiddenSelectedCount > 0 && (
          <span className={styles.hiddenSelection}>
            {sprintf(t.hidden_by_search, { count: hiddenSelectedCount })}
            <Button className={styles.linkButton} onClick={clearSearch} size="small" type="link">
              {t.clear_search}
            </Button>
          </span>
        )}
      </div>
      {hasNoMatch ? (
        <div className={styles.empty}>
          <p>{t.no_match}</p>
          <Button onClick={clearSearch} size="small">
            {t.clear_search}
          </Button>
        </div>
      ) : (
        <>
          <ObjectTree
            canDrag={canReorder}
            canDrop={canDrop}
            canRename={isRenameable}
            getMenuItems={getMenuItems}
            hasMenus={!isSheet}
            isSearching={isSearching}
            label={t.tree_label}
            onActivate={onActivate}
            onDragStart={onDragStart}
            onDrop={onDrop}
            onEscape={onEscape}
            onMenuAction={onMenuAction}
            onRename={onRename}
            ref={treeRef}
            reveal={reveal}
            rowHeight={rowHeight}
            rows={rows}
            selectedKeys={selectedKeys}
          />
          {isEmptyDocument && <p className={styles.emptyNote}>{t.empty}</p>}
        </>
      )}
    </>
  );
};

export default ObjectListContent;

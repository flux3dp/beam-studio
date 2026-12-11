import React, { useCallback, useRef } from 'react';

import { SearchOutlined } from '@ant-design/icons';
import { Button, Input } from 'antd';
import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import { canRename, renameObject } from './commands';
import styles from './ObjectList.module.scss';
import type { ActivateOptions } from './ObjectTree';
import ObjectTree from './ObjectTree';
import { getProtection, getRange, normalizeQuery } from './rows';
import { applySelection } from './selection';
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
}

/** Search, status and the tree: the part the desktop panel and the phone sheet share */
const ObjectListContent = ({
  model,
  onEscape,
  onSelected,
  rowHeight,
  treeRef: externalTreeRef,
}: ObjectListContentProps): React.JSX.Element => {
  const { object_list: t } = useI18n();
  const ownTreeRef = useRef<HTMLDivElement | null>(null);
  const treeRef = externalTreeRef ?? ownTreeRef;
  const setQuery = useObjectListStore((state) => state.setQuery);
  const { hiddenSelectedCount, matchCount, noteListSelection, projection, query, reveal, rows, selectedKeys } = model;
  const isSearching = Boolean(normalizeQuery(query));
  const clearSearch = useCallback(() => setQuery(''), [setQuery]);

  const onActivate = useCallback(
    (row: ObjectRow, { fallbackAnchorKey, isRange, isToggle }: ActivateOptions) => {
      const store = useObjectListStore.getState();
      const isListed = (key: null | string): key is string => Boolean(key) && rows.some((item) => item.key === key);
      const anchor = isListed(store.anchorKey)
        ? store.anchorKey
        : isListed(fallbackAnchorKey)
          ? fallbackAnchorKey
          : null;
      const current = [...selectedKeys]
        .map((key) => projection.byKey.get(key))
        .filter((entry): entry is ObjectEntry => Boolean(entry));
      let next: ObjectEntry[];

      if (isRange && anchor) {
        const range = getRange(rows, anchor, row.key) ?? [row.entry];

        next = isToggle ? [...new Set([...current, ...range])] : range;
      } else if (isToggle) {
        next = selectedKeys.has(row.key) ? current.filter(({ key }) => key !== row.key) : [...current, row.entry];
      } else {
        next = [row.entry];
      }

      // a range keeps its anchor; anything else starts a new one
      if (!(isRange && anchor)) store.setAnchorKey(row.key);

      const editable = next.filter((entry) => {
        const layer = projection.layerByKey.get(entry.layerKey);

        return layer && !getProtection(layer, entry);
      });

      noteListSelection(editable);

      if (applySelection(editable.map(({ element }) => element))) onSelected?.();
    },
    [noteListSelection, onSelected, projection, rows, selectedKeys],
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

  const isRenameable = useCallback((row: ObjectRow) => !row.protection && canRename(row.entry), []);

  const getMenuItems = useCallback(
    (row: ObjectRow): MenuItems => [{ disabled: !isRenameable(row), key: 'rename', label: t.rename }],
    [isRenameable, t],
  );

  const onMenuAction = useCallback(() => {}, []);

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
            canRename={isRenameable}
            getMenuItems={getMenuItems}
            isSearching={isSearching}
            label={t.tree_label}
            onActivate={onActivate}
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

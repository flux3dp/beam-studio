/* eslint-disable reactRefresh/only-export-components */
import type { KeyboardEvent, ReactNode } from 'react';
import React, { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { chunk } from 'remeda';

import styles from './Content.module.scss';

/** Tiles per visual row, as in Content.module.scss */
export const TILE_COLUMNS = 6;

interface TileGridContextType {
  /** Moves focus away from a tile that is about to disappear */
  onTileGone: (key: string) => void;
  setActiveKey: (key: string) => void;
  setReady: (key: string, ready: boolean) => void;
  tabIndexOf: (key: string) => number;
}

const TileGridContext = createContext<null | TileGridContextType>(null);

export interface TileGridItem {
  key: string;
  node: ReactNode;
}

interface TileGridProps {
  items: TileGridItem[];
  /** Accessible name of the section: its sub-category, Recently Used, or the search term */
  label: string;
}

const getCells = (container: HTMLElement | null): HTMLElement[] =>
  Array.from(container?.querySelectorAll<HTMLElement>('[data-tile-key]') ?? []);

const isReady = (cell: HTMLElement | undefined): cell is HTMLElement => cell?.dataset.ready === 'true';

const focusCell = (cell: HTMLElement): void => cell.querySelector<HTMLElement>('button')?.focus();

/**
 * One section of thumbnails as an ARIA grid with a roving tab stop: Tab enters the section once,
 * arrow keys move between ready tiles (no wrap), Enter/Space activate the focused tile. Rows and
 * cells use `display: contents`, so the tiles stay items of the surrounding CSS grid.
 */
const TileGrid = ({ items, label }: TileGridProps): ReactNode => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeKey, setActiveKey] = useState<null | string>(null);
  const [readyKeys, setReadyKeys] = useState<Set<string>>(() => new Set());
  const keys = useMemo(() => items.map(({ key }) => key), [items]);
  const stopKey = useMemo(() => {
    if (activeKey && readyKeys.has(activeKey) && keys.includes(activeKey)) return activeKey;

    // the previous tab stop is gone: the next ready tile after it, else the first one
    const from = activeKey ? keys.indexOf(activeKey) : -1;

    return keys.slice(from + 1).find((key) => readyKeys.has(key)) ?? keys.find((key) => readyKeys.has(key)) ?? null;
  }, [activeKey, keys, readyKeys]);

  const setReady = useCallback((key: string, ready: boolean) => {
    setReadyKeys((prev) => {
      if (prev.has(key) === ready) return prev;

      const next = new Set(prev);

      if (ready) next.add(key);
      else next.delete(key);

      return next;
    });
  }, []);

  const onTileGone = useCallback((key: string) => {
    const cells = getCells(containerRef.current);
    const index = cells.findIndex((cell) => cell.dataset.tileKey === key);
    const target = cells.slice(index + 1).find(isReady) ?? cells.slice(0, Math.max(index, 0)).reverse().find(isReady);

    if (target) {
      setActiveKey(target.dataset.tileKey!);
      focusCell(target);
    }
  }, []);

  const contextValue = useMemo<TileGridContextType>(
    () => ({ onTileGone, setActiveKey, setReady, tabIndexOf: (key) => (key === stopKey ? 0 : -1) }),
    [onTileGone, setReady, stopKey],
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      // let the button activate, but keep the canvas shortcuts out of it
      e.stopPropagation();

      return;
    }

    if (!['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp'].includes(e.key)) return;

    e.preventDefault();
    e.stopPropagation();

    const cells = getCells(containerRef.current);
    const current = (e.target as HTMLElement).closest<HTMLElement>('[data-tile-key]');
    const index = current ? cells.indexOf(current) : -1;

    if (index < 0) return;

    let target: HTMLElement | undefined;

    if (e.key === 'ArrowRight') {
      target = cells.slice(index + 1).find(isReady);
    } else if (e.key === 'ArrowLeft') {
      target = cells.slice(0, index).reverse().find(isReady);
    } else {
      const row = Math.floor(index / TILE_COLUMNS);
      const targetRow = e.key === 'ArrowDown' ? row + 1 : row - 1;
      const rowCells = cells.slice(targetRow * TILE_COLUMNS, (targetRow + 1) * TILE_COLUMNS);

      if (targetRow >= 0 && rowCells.length > 0) {
        // same column, or the nearest ready one in that row (a short last row included)
        const column = Math.min(index % TILE_COLUMNS, rowCells.length - 1);
        const byDistance = rowCells
          .map((cell, i) => ({ cell, distance: Math.abs(i - column) + (i < column ? 0 : 0.5) }))
          .sort((a, b) => a.distance - b.distance);

        target = byDistance.find(({ cell }) => isReady(cell))?.cell;
      }
    }

    if (target) {
      setActiveKey(target.dataset.tileKey!);
      focusCell(target);
    }
  };

  return (
    <TileGridContext value={contextValue}>
      <div aria-label={label} className={styles['tile-grid']} onKeyDown={handleKeyDown} ref={containerRef} role="grid">
        {chunk(items, TILE_COLUMNS).map((rowItems) => (
          <div className={styles['tile-row']} key={rowItems[0].key} role="row">
            {rowItems.map(({ key, node }) => (
              <React.Fragment key={key}>{node}</React.Fragment>
            ))}
          </div>
        ))}
      </div>
    </TileGridContext>
  );
};

/**
 * Hooks a tile into its TileGrid: reports whether it can be activated and gives its tab index.
 * Outside a TileGrid the tile is a plain tab stop.
 */
export const useTile = (key: string, ready: boolean) => {
  const grid = use(TileGridContext);
  const setReady = grid?.setReady;

  useEffect(() => {
    setReady?.(key, ready);
  }, [key, ready, setReady]);

  useEffect(() => () => setReady?.(key, false), [key, setReady]);

  return {
    onFocus: () => grid?.setActiveKey(key),
    onGone: () => grid?.onTileGone(key),
    tabIndex: grid ? grid.tabIndexOf(key) : 0,
  };
};

export default TileGrid;

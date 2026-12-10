import type { ReactNode } from 'react';
import React, { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button, Input } from 'antd';
import { sprintf } from 'sprintf-js';
import { useShallow } from 'zustand/shallow';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import { matchesFilter } from '@core/helpers/myAssets/names';
import {
  clearLibrary,
  favoriteTileKey,
  loadLibrary,
  removeFavorite,
  selectHasAnything,
  selectVisibleFavorites,
  useMyAssetsStore,
} from '@core/helpers/myAssets/store';
import type { FavoriteRecord } from '@core/helpers/myAssets/types';
import useI18n from '@core/helpers/useI18n';
import type { ILang } from '@core/interfaces/ILang';

import { getBuiltinKeyName } from '../Element/elementName';
import { importElementToCanvas } from '../utils/importElement';

import AssetRow from './AssetRow';
import BuiltinThumbnail from './BuiltinThumbnail';
import confirmDestructive from './confirmDestructive';
import { ElementLibraryContext } from './ElementLibraryContext';
import styles from './MyAssets.module.scss';

type ListName = 'favorites';

interface RowError {
  message: string;
  retry?: () => void;
}

const getFavoriteName = (favorite: FavoriteRecord, t: ILang): string =>
  favorite.kind === 'builtin' ? getBuiltinKeyName(favorite.key, t) : sprintf(t.my_assets.online_icon, favorite.id);

/**
 * Elements > My Assets in the canvas drawer: favorites kept from Icons, newest first, each with
 * Insert and Remove; a local filter; and Clear library. Everything stays on this device.
 */
const MyAssets = (): ReactNode => {
  const library = use(ElementLibraryContext);
  const { addToHistory, selectElement } = use(ElementPanelContext);
  const t = useI18n();
  const lang = t.my_assets;
  const { artwork, bucket, favorites, loaded, unavailable } = useMyAssetsStore(
    useShallow(({ artwork, bucket, favorites, loaded, unavailable }) => ({
      artwork,
      bucket,
      favorites,
      loaded,
      unavailable,
    })),
  );
  const [filter, setFilter] = useState('');
  const [rowErrors, setRowErrors] = useState<Record<string, RowError>>({});
  const [missing, setMissing] = useState<Set<string>>(() => new Set());
  const [announcement, setAnnouncement] = useState('');
  const insertingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<{ index: number; list: ListName } | null>(null);

  // entering My Assets reads the library again: another tab may have changed it
  useEffect(() => {
    loadLibrary();
  }, []);

  const announce = useCallback((text: string) => {
    setAnnouncement((previous) => (previous === text ? `${text} ` : text));
  }, []);

  const setRowError = (key: string, error: null | RowError) =>
    setRowErrors(({ [key]: _, ...rest }) => (error ? { ...rest, [key]: error } : rest));

  const visibleFavorites = useMemo(() => selectVisibleFavorites({ bucket, favorites }), [bucket, favorites]);
  const shownFavorites = useMemo(
    () => visibleFavorites.filter((favorite) => matchesFilter(getFavoriteName(favorite, t), filter)),
    [visibleFavorites, filter, t],
  );
  const hasAnything = selectHasAnything({ artwork, favorites });
  const noMatches = Boolean(filter.trim()) && visibleFavorites.length > 0 && shownFavorites.length === 0;

  // after a removal: the row that took its place, else the list heading
  useEffect(() => {
    const pending = pendingFocusRef.current;

    if (!pending) return;

    pendingFocusRef.current = null;

    const list = containerRef.current?.querySelector(`[data-list="${pending.list}"]`);
    const rows = Array.from(list?.querySelectorAll<HTMLElement>('[data-asset-row]') ?? []);
    const target = rows[pending.index] ?? containerRef.current?.querySelector<HTMLElement>(`#my-assets-${pending.list}`);

    target?.focus();
  }, [favorites, artwork]);

  if (!library) return null;

  const runInsert = async (key: string, place: Parameters<typeof library.insertAsset>[0]): Promise<boolean> => {
    if (insertingRef.current) return false;

    insertingRef.current = true;
    setRowError(key, null);

    try {
      return await selectElement(key, () => library.insertAsset(place));
    } finally {
      insertingRef.current = false;
    }
  };

  const insertFavorite = async (favorite: FavoriteRecord) => {
    const key = favoriteTileKey(favorite);

    if (favorite.kind !== 'builtin') return;

    const inserted = await runInsert(key, (placement) => importElementToCanvas(key, placement));

    if (!inserted) {
      setRowError(key, { message: lang.load_failed, retry: () => insertFavorite(favorite) });

      return;
    }

    const [folder, fileName] = key.split('/');

    // the same Recently Used entry an insert from Icons makes
    addToHistory({ path: { fileName, folder }, type: 'builtin' });
  };

  const removeFavoriteRow = async (favorite: FavoriteRecord, index: number) => {
    const key = favoriteTileKey(favorite);
    const name = getFavoriteName(favorite, t);

    if (!(await confirmDestructive({ caption: sprintf(lang.remove_confirm, name), confirmLabel: lang.remove }))) return;

    try {
      pendingFocusRef.current = { index, list: 'favorites' };
      removeFavorite(favorite);
      announce(lang.removed_from_favorites);
    } catch (error) {
      pendingFocusRef.current = null;
      console.error('My Assets: cannot remove a favorite', error);
      setRowError(key, { message: lang.remove_failed });
    }
  };

  const clearAll = async () => {
    const confirmed = await confirmDestructive({
      caption: lang.clear_library_confirm_title,
      confirmLabel: lang.clear_library,
      message: lang.clear_library_confirm_message,
    });

    if (!confirmed) return;

    try {
      pendingFocusRef.current = { index: -1, list: 'favorites' };
      clearLibrary();
      setRowErrors({});
    } catch (error) {
      pendingFocusRef.current = null;
      console.error('My Assets: cannot clear the library', error);
      announce(lang.remove_failed);
    }
  };

  const renderFavorites = () => {
    if (visibleFavorites.length === 0) return <p className={styles.empty}>{lang.no_favorites}</p>;

    if (shownFavorites.length === 0) return null;

    return (
      <ul aria-labelledby="my-assets-favorites" className={styles.list} data-list="favorites">
        {shownFavorites.map((favorite, index) => {
          const key = favoriteTileKey(favorite);
          const isMissing = missing.has(key);

          return (
            <AssetRow
              blockedReason={isMissing ? lang.load_failed : undefined}
              error={rowErrors[key]}
              key={key}
              name={getFavoriteName(favorite, t)}
              onInsert={() => insertFavorite(favorite)}
              onRemove={() => removeFavoriteRow(favorite, index)}
              thumbnail={
                favorite.kind === 'builtin' ? (
                  <BuiltinThumbnail
                    iconKey={key}
                    onMissing={() => setMissing((previous) => new Set(previous).add(key))}
                  />
                ) : null
              }
            />
          );
        })}
      </ul>
    );
  };

  return (
    <div className={styles.section} ref={containerRef}>
      <p className={styles.disclosure}>{lang.disclosure}</p>
      <div className={styles.toolbar}>
        <Input
          allowClear
          aria-label={lang.filter_placeholder}
          className={styles.filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={lang.filter_placeholder}
          size="small"
          type="search"
          value={filter}
        />
      </div>
      <div aria-live="polite" className={styles['visually-hidden']} role="status">
        {announcement}
      </div>
      {unavailable ? (
        <div className={styles.unavailable} role="alert">
          {lang.storage_unavailable}
          <Button onClick={loadLibrary} size="small" type="link">
            {lang.retry}
          </Button>
        </div>
      ) : !loaded ? (
        <p className={styles.loading}>{lang.loading}</p>
      ) : (
        <>
          <h3 className={styles.heading} id="my-assets-favorites" tabIndex={-1}>
            {lang.favorites}
          </h3>
          {renderFavorites()}
          {noMatches && (
            <div className={styles.empty} role="status">
              {lang.no_matches}
              <Button onClick={() => setFilter('')} size="small" type="link">
                {lang.clear_filter}
              </Button>
            </div>
          )}
          {hasAnything && (
            <Button className={styles['clear-library']} danger onClick={clearAll} size="small">
              {lang.clear_library}
            </Button>
          )}
        </>
      )}
    </div>
  );
};

export default MyAssets;

import type { ReactNode } from 'react';
import React, { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { CloudOutlined } from '@ant-design/icons';
import type { InputRef } from 'antd';
import { Button, Input } from 'antd';
import { sprintf } from 'sprintf-js';
import { useShallow } from 'zustand/shallow';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import type { SelectionIssue, SelectionSnapshot } from '@core/helpers/myAssets/capture';
import { captureSelection, checkSelection, getSelectionMembers } from '@core/helpers/myAssets/capture';
import { canInsertIntoCurrentLayer, insertArtwork, isLargerThanWorkarea } from '@core/helpers/myAssets/insertArtwork';
import { getDefaultName, matchesFilter } from '@core/helpers/myAssets/names';
import { createPrincipalGuard } from '@core/helpers/myAssets/principal';
import {
  clearLibrary,
  favoriteTileKey,
  loadLibrary,
  removeArtwork,
  removeFavorite,
  selectHasAnything,
  selectVisibleFavorites,
  useMyAssetsStore,
} from '@core/helpers/myAssets/store';
import type { ArtworkRecord, FavoriteRecord } from '@core/helpers/myAssets/types';
import useI18n from '@core/helpers/useI18n';
import type { ILang } from '@core/interfaces/ILang';

import { getBuiltinKeyName } from '../Element/elementName';
import { importElementToCanvas } from '../utils/importElement';

import { formatArtworkSize, getArtworkPreviewUrl } from './artworkPreview';
import AssetRow from './AssetRow';
import BuiltinThumbnail from './BuiltinThumbnail';
import confirmDestructive from './confirmDestructive';
import { ElementLibraryContext } from './ElementLibraryContext';
import styles from './MyAssets.module.scss';
import SaveSelectionForm from './SaveSelectionForm';

type ListName = 'artwork' | 'favorites';

const SAVE_BUTTON_ID = 'my-assets-save-selection';

interface RowError {
  message: string;
  retry?: () => void;
}

const getFavoriteName = (favorite: FavoriteRecord, t: ILang): string =>
  favorite.kind === 'builtin' ? getBuiltinKeyName(favorite.key, t) : sprintf(t.my_assets.online_icon, favorite.id);

const getIssueText = (issue: SelectionIssue, lang: ILang['my_assets']): string =>
  ({
    empty: lang.no_saved_artwork,
    layer: lang.reason_layer,
    protected: lang.reason_protected,
    text: lang.reason_text,
    too_large: lang.reason_too_large,
    unsupported: lang.reason_unsupported,
  })[issue];

/**
 * Elements > My Assets in the canvas drawer: favorites kept from Icons and artwork saved from the
 * canvas, newest first, each with Insert and Remove; Save selection; a local filter; and Clear
 * library. Everything stays on this device.
 */
const MyAssets = (): ReactNode => {
  const library = use(ElementLibraryContext);
  const { addToHistory, historyIcons, selectElement } = use(ElementPanelContext);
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
  const filterRef = useRef<InputRef>(null);
  const [filter, setFilter] = useState('');
  const [rowErrors, setRowErrors] = useState<Record<string, RowError>>({});
  const [missing, setMissing] = useState<Set<string>>(() => new Set());
  const [announcement, setAnnouncement] = useState('');
  const insertingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const pendingFocusRef = useRef<null | { index: number; list: ListName }>(null);
  const [saving, setSaving] = useState<null | { defaultName: string; snapshot: SelectionSnapshot }>(null);
  const [saveIssue, setSaveIssue] = useState<null | SelectionIssue>(null);
  const selectedElement = useSelectedElementStore((state) => state.selectedElement);
  const selectedElements = useSelectedElementStore((state) => state.selectedElements);

  // re-render when the work area changes: oversize artwork waits for a larger one
  useDocumentStore((state) => state.workarea);

  const selectionIssue = useMemo(
    () => checkSelection(getSelectionMembers(selectedElement, selectedElements)),
    [selectedElement, selectedElements],
  );

  // a reason given on activation (too large) holds until the selection changes
  useEffect(() => setSaveIssue(null), [selectedElement, selectedElements]);

  // entering My Assets reads the library again: another tab may have changed it
  useEffect(() => {
    loadLibrary();
  }, []);

  const announce = useCallback((text: string) => {
    setAnnouncement((previous) => (previous === text ? `${text}\u00A0` : text));
  }, []);

  const setRowError = (key: string, error: null | RowError) =>
    setRowErrors(({ [key]: _, ...rest }) => (error ? { ...rest, [key]: error } : rest));

  const visibleFavorites = useMemo(() => selectVisibleFavorites({ bucket, favorites }), [bucket, favorites]);
  const shownFavorites = useMemo(
    () => visibleFavorites.filter((favorite) => matchesFilter(getFavoriteName(favorite, t), filter)),
    [visibleFavorites, filter, t],
  );
  const shownArtwork = useMemo(() => artwork.filter((item) => matchesFilter(item.name, filter)), [artwork, filter]);
  const hasAnything = selectHasAnything({ artwork, favorites });
  const noMatches =
    Boolean(filter.trim()) &&
    visibleFavorites.length + artwork.length > 0 &&
    shownFavorites.length + shownArtwork.length === 0;
  const issue = saveIssue ?? selectionIssue;

  // after a removal: the row that took its place, else the list heading
  useEffect(() => {
    const pending = pendingFocusRef.current;

    if (!pending) return;

    pendingFocusRef.current = null;

    const list = containerRef.current?.querySelector(`[data-list="${pending.list}"]`);
    const rows = Array.from(list?.querySelectorAll<HTMLElement>('[data-asset-row]') ?? []);
    const target =
      rows[pending.index] ?? containerRef.current?.querySelector<HTMLElement>(`#my-assets-${pending.list}`);

    target?.focus();
  }, [favorites, artwork]);

  // after Save or Cancel: the new row, or the button that opened the form
  const focusAfterForm = useRef<null | string>(null);

  useEffect(() => {
    if (saving || !focusAfterForm.current) return;

    const target = focusAfterForm.current;

    focusAfterForm.current = null;
    containerRef.current?.querySelector<HTMLElement>(target)?.focus();
  }, [saving]);

  if (!library) return null;

  const startSave = () => {
    // read the selection again now: it may have changed since this panel last rendered
    const { selectedElement: current, selectedElements: currentElements } = useSelectedElementStore.getState();
    const result = captureSelection(current, currentElements);

    if ('issue' in result) {
      setSaveIssue(result.issue);

      return;
    }

    setSaveIssue(null);
    setSaving({
      defaultName: getDefaultName(
        lang.default_name,
        artwork.map(({ name }) => name),
      ),
      snapshot: result.snapshot,
    });
  };

  const runInsert = async (key: string, place: Parameters<typeof library.insertAsset>[0]): Promise<boolean> => {
    if (insertingRef.current) return false;

    const trigger = document.activeElement;

    insertingRef.current = true;
    setRowError(key, null);

    try {
      return await selectElement(key, () => library.insertAsset(place));
    } finally {
      insertingRef.current = false;

      // Canvas selection blurs the Insert button. Keep it available for repeat placement on desktop.
      if (
        document.activeElement === document.body &&
        trigger instanceof HTMLButtonElement &&
        containerRef.current?.contains(trigger)
      ) {
        trigger.focus({ preventScroll: true });
      }
    }
  };

  const insertOnlineFavorite = async (key: string, id: string, retry: () => void) => {
    // the reference holds no artwork: an online icon always comes from the service
    if (!navigator.onLine) {
      setRowError(key, { message: lang.connect_to_insert, retry });

      return;
    }

    const authorize = createPrincipalGuard();

    if (!(await runInsert(key, (placement) => importElementToCanvas(key, placement, { authorize })))) {
      // after a change of account the row is gone with its result: nothing to report on it
      if (authorize()) setRowError(key, { message: lang.icon_unavailable, retry });

      return;
    }

    // Recently Used shows online icons with their current preview, which a reference does not
    // keep: an entry already there moves up, none is made up
    const entry = historyIcons.find((item) => item.npIcon?.id === id);

    if (entry) addToHistory(entry);
  };

  const insertFavorite = async (favorite: FavoriteRecord) => {
    const key = favoriteTileKey(favorite);
    const retry = () => insertFavorite(favorite);

    if (favorite.kind === 'np') {
      await insertOnlineFavorite(key, favorite.id, retry);

      return;
    }

    const inserted = await runInsert(key, (placement) => importElementToCanvas(key, placement));

    if (!inserted) {
      setRowError(key, { message: lang.load_failed, retry });

      return;
    }

    const [folder, fileName] = key.split('/');

    // the same Recently Used entry an insert from Icons makes
    addToHistory({ path: { fileName, folder }, type: 'builtin' });
  };

  const insertSaved = async (record: ArtworkRecord) => {
    const key = `asset/${record.id}`;

    if (!canInsertIntoCurrentLayer()) {
      setRowError(key, { message: lang.layer_unavailable });

      return;
    }

    if (!(await runInsert(key, (placement) => insertArtwork(record, placement)))) {
      setRowError(key, { message: lang.load_failed, retry: () => insertSaved(record) });
    }
  };

  const removeSaved = async (record: ArtworkRecord, index: number) => {
    const key = `asset/${record.id}`;

    if (
      !(await confirmDestructive({ caption: sprintf(lang.remove_confirm, record.name), confirmLabel: lang.remove }))
    ) {
      return;
    }

    try {
      pendingFocusRef.current = { index, list: 'artwork' };
      removeArtwork(record.id);
      announce(sprintf(lang.removed_asset, record.name));
    } catch (error) {
      pendingFocusRef.current = null;
      console.error('My Assets: cannot remove saved artwork', error);
      setRowError(key, { message: lang.remove_failed });
    }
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
      announce(`${lang.clear_library} — ${lang.done}`);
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
                ) : (
                  <CloudOutlined aria-hidden />
                )
              }
            />
          );
        })}
      </ul>
    );
  };

  const renderArtwork = () => {
    if (artwork.length === 0) return <p className={styles.empty}>{lang.no_saved_artwork}</p>;

    if (shownArtwork.length === 0) return null;

    return (
      <ul aria-labelledby="my-assets-artwork" className={styles.list} data-list="artwork">
        {shownArtwork.map((record, index) => {
          const key = `asset/${record.id}`;

          return (
            <AssetRow
              blockedReason={isLargerThanWorkarea(record.bounds) ? lang.larger_than_workarea : undefined}
              error={rowErrors[key]}
              key={record.id}
              meta={formatArtworkSize(record.bounds, lang)}
              name={record.name}
              onInsert={() => insertSaved(record)}
              onRemove={() => removeSaved(record, index)}
              thumbnail={<img alt="" src={getArtworkPreviewUrl(record.markup, record.bounds)} />}
            />
          );
        })}
      </ul>
    );
  };

  if (saving) {
    return (
      <div className={styles.section} ref={containerRef}>
        <SaveSelectionForm
          defaultName={saving.defaultName}
          onCancel={() => {
            focusAfterForm.current = `#${SAVE_BUTTON_ID}`;
            setSaving(null);
          }}
          onSaved={() => {
            focusAfterForm.current = '[data-list="artwork"] [data-asset-row]';
            setFilter('');
            setSaving(null);
            announce(lang.asset_saved);
          }}
          snapshot={saving.snapshot}
        />
        <div aria-live="polite" className={styles['visually-hidden']} role="status">
          {announcement}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.section} ref={containerRef}>
      <p className={styles.disclosure}>{lang.disclosure}</p>
      <div className={styles.toolbar}>
        <Input
          allowClear
          aria-label={lang.filter_placeholder}
          className={styles.filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && filter) {
              event.stopPropagation();

              if (!event.nativeEvent.isComposing) setFilter('');
            }
          }}
          placeholder={lang.filter_placeholder}
          ref={filterRef}
          size="small"
          type="search"
          value={filter}
        />
        <div className={styles.save}>
          <Button
            aria-describedby={issue ? `${SAVE_BUTTON_ID}-reason` : undefined}
            // a reason found on activation (too large) is shown without taking the focus away
            disabled={Boolean(selectionIssue) || unavailable}
            id={SAVE_BUTTON_ID}
            onClick={startSave}
            size="small"
            type="primary"
          >
            {lang.save_selection}
          </Button>
        </div>
      </div>
      {issue && (
        <p className={styles.reason} id={`${SAVE_BUTTON_ID}-reason`}>
          {getIssueText(issue, lang)}
        </p>
      )}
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
          <h3 className={styles.heading} id="my-assets-artwork" tabIndex={-1}>
            {lang.saved_artwork}
          </h3>
          {renderArtwork()}
          {noMatches && (
            <div className={styles.empty} role="status">
              {lang.no_matches}
              <Button
                onClick={() => {
                  setFilter('');
                  filterRef.current?.focus();
                }}
                size="small"
                type="link"
              >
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

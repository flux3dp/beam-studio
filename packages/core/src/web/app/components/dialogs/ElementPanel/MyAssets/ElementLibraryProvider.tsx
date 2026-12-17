import type { ReactNode } from 'react';
import React, { use, useCallback, useEffect, useMemo, useState } from 'react';

import { useShallow } from 'zustand/shallow';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import {
  favoriteTileKey,
  loadLibrary,
  selectVisibleFavorites,
  toggleFavorite,
  useMyAssetsStore,
} from '@core/helpers/myAssets/store';
import type { FavoriteTarget } from '@core/helpers/myAssets/types';
import { LibraryError } from '@core/helpers/myAssets/types';
import useI18n from '@core/helpers/useI18n';

import { getSectionPanelId, ICONS_SECTION_KEY } from '../sections';

import type { ElementLibraryContextType } from './ElementLibraryContext';
import { ElementLibraryContext } from './ElementLibraryContext';

interface ElementLibraryProviderProps {
  children: ReactNode;
  insertAsset: ElementLibraryContextType['insertAsset'];
}

/** Choose-favorites mode and asset placement for the canvas Elements drawer */
const ElementLibraryProvider = ({ children, insertAsset }: ElementLibraryProviderProps): ReactNode => {
  const { open } = use(ElementPanelContext);
  const lang = useI18n().my_assets;
  const [choosing, setChoosingState] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const { bucket, favorites } = useMyAssetsStore(useShallow(({ bucket, favorites }) => ({ bucket, favorites })));
  const favoriteKeys = useMemo(
    () => new Set(selectVisibleFavorites({ bucket, favorites }).map(favoriteTileKey)),
    [bucket, favorites],
  );
  // the same words twice in a row must still be spoken: alternate a trailing no-break space
  const announce = useCallback((text: string) => {
    setAnnouncement((previous) => (previous === text ? `${text}\u00A0` : text));
  }, []);

  const setChoosing = useCallback((value: boolean) => {
    if (value) loadLibrary();

    setChoosingState(value);
    setAnnouncement('');
  }, []);

  // closing the drawer ends the mode; the choices made are kept
  useEffect(() => {
    if (!open) setChoosing(false);
  }, [open, setChoosing]);

  // Esc ends the mode instead of closing the drawer, while focus is in the Icons grid
  useEffect(() => {
    if (!choosing) return undefined;

    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest(`#${getSectionPanelId(ICONS_SECTION_KEY)}`)) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        // Preserve native deletion in the search field.
        if (e.target.closest('button')) {
          e.preventDefault();
          e.stopPropagation();
        }

        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setChoosing(false);
      }
    };

    document.addEventListener('keydown', onKeyDown, true);

    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [choosing, setChoosing]);

  const toggle = useCallback(
    (target: FavoriteTarget) => {
      try {
        announce(toggleFavorite(target) ? lang.added_to_favorites : lang.removed_from_favorites);
      } catch (error) {
        const code = error instanceof LibraryError ? error.code : 'unavailable';

        console.error('My Assets: cannot change a favorite', error);
        announce(code === 'full' ? lang.library_full : lang.save_failed);
      }
    },
    [announce, lang],
  );

  const value = useMemo<ElementLibraryContextType>(
    () => ({ announcement, choosing, favoriteKeys, insertAsset, setChoosing, toggleFavorite: toggle }),
    [announcement, choosing, favoriteKeys, insertAsset, setChoosing, toggle],
  );

  return <ElementLibraryContext value={value}>{children}</ElementLibraryContext>;
};

export default ElementLibraryProvider;

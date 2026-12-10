import { createContext } from 'react';

import type { PlaceNewContentOptions } from '@core/app/svgedit/operations/placeNewContent';
import type { FavoriteTarget } from '@core/helpers/myAssets/types';

/** Places artwork the way the canvas Elements drawer does; resolves to what was placed, if anything */
export type PlaceAsset = (placement: PlaceNewContentOptions) => null | Promise<null | SVGElement> | SVGElement;

export interface ElementLibraryContextType {
  /** The polite message of the last favorite toggle, for the choose-favorites bar to speak */
  announcement: string;
  /** Whether the Icons grid toggles favorites instead of inserting */
  choosing: boolean;
  /** Tile keys of the visible favorites (`folder/file`, `np/{id}`) */
  favoriteKeys: Set<string>;
  /**
   * Places an asset with the drawer's placement (beside an open drawer, phone framing).
   * @returns false when nothing was placed: a failed insert
   */
  insertAsset: (place: PlaceAsset) => Promise<boolean>;
  setChoosing: (choosing: boolean) => void;
  /** Keeps or lets go of an icon at once; on failure the state stays and the error is spoken */
  toggleFavorite: (target: FavoriteTarget) => void;
}

/**
 * The standalone canvas library only (Elements drawer). The generators' icon picker has no
 * provider: null there means no choose-favorites mode and no My Assets.
 */
export const ElementLibraryContext = createContext<ElementLibraryContextType | null>(null);


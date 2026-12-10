import React, { use, useState } from 'react';

import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import useI18n from '@core/helpers/useI18n';
import type { IIcon } from '@core/interfaces/INounProject';

import { ElementLibraryContext } from '../MyAssets/ElementLibraryContext';
import { useTile } from '../TileGrid';

import styles from './Element.module.scss';
import FavoriteMark from './FavoriteMark';

interface NPElementProps {
  /** The sub-category or search term the icon is shown under, for its accessible name */
  contextLabel?: string;
  icon: IIcon;
}

const NPElement = ({ contextLabel, icon }: NPElementProps) => {
  const { addToHistory, selectElement } = use(ElementPanelContext);
  // the canvas drawer only: while choosing favorites, the tile toggles instead of inserting
  const library = use(ElementLibraryContext);
  const lang = useI18n().beambox.elements_panel;
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(icon.hidden);
  const key = `np/${icon.id}`;
  const { onFocus, onGone, tabIndex } = useTile(key, !isLoading && !hasError);

  if (hasError) return null;

  const choosing = Boolean(library?.choosing);
  const isFavorite = choosing && library!.favoriteKeys.has(key);

  const image = (
    <img
      alt=""
      onError={(e) => {
        if (e.currentTarget.closest('[data-tile-key]')?.contains(document.activeElement)) onGone();

        icon.hidden = true;
        setHasError(true);
      }}
      onLoad={() => setIsLoading(false)}
      src={icon.thumbnail_url}
    />
  );

  return (
    <div className={styles.cell} data-ready={String(!isLoading)} data-tile-key={key} role="gridcell">
      {isLoading ? (
        // not ready to insert yet: neither focusable nor clickable
        <div className={classNames(styles.icon, styles.loading)} id={icon.id}>
          {image}
        </div>
      ) : (
        <button
          aria-label={
            contextLabel ? sprintf(lang.icon_with_context, contextLabel, icon.id) : sprintf(lang.icon_by_id, icon.id)
          }
          aria-pressed={choosing ? isFavorite : undefined}
          className={classNames(styles.icon, { [styles.choosing]: choosing })}
          id={icon.id}
          onClick={async () => {
            if (choosing) {
              // a reference only: nothing is downloaded until the favorite is inserted
              library!.toggleFavorite({ id: icon.id, kind: 'np' });

              return;
            }

            addToHistory({ npIcon: icon, type: 'np' });

            await selectElement(key);
          }}
          onFocus={onFocus}
          tabIndex={tabIndex}
          type="button"
        >
          {image}
          {choosing && <FavoriteMark checked={isFavorite} />}
        </button>
      )}
    </div>
  );
};

export default NPElement;

import React, { use, useState } from 'react';

import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import useI18n from '@core/helpers/useI18n';
import type { IIcon } from '@core/interfaces/INounProject';

import { useTile } from '../TileGrid';

import styles from './Element.module.scss';

interface NPElementProps {
  /** The sub-category or search term the icon is shown under, for its accessible name */
  contextLabel?: string;
  icon: IIcon;
}

const NPElement = ({ contextLabel, icon }: NPElementProps) => {
  const { addToHistory, selectElement } = use(ElementPanelContext);
  const lang = useI18n().beambox.elements_panel;
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(icon.hidden);
  const key = `np/${icon.id}`;
  const { onFocus, onGone, tabIndex } = useTile(key, !isLoading && !hasError);

  if (hasError) return null;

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
          className={styles.icon}
          id={icon.id}
          onClick={async () => {
            addToHistory({ npIcon: icon, type: 'np' });

            await selectElement(key);
          }}
          onFocus={onFocus}
          tabIndex={tabIndex}
          type="button"
        >
          {image}
        </button>
      )}
    </div>
  );
};

export default NPElement;

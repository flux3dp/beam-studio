import type { ComponentType } from 'react';
import React, { use, useEffect, useMemo } from 'react';

import Icon from '@ant-design/icons';
import classNames from 'classnames';

import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import useForceUpdate from '@core/helpers/use-force-update';
import useI18n from '@core/helpers/useI18n';

import { ElementLibraryContext } from '../MyAssets/ElementLibraryContext';
import { useTile } from '../TileGrid';

import styles from './Element.module.scss';
import { getElementName } from './elementName';
import FavoriteMark from './FavoriteMark';
import importIcon from './importIcon';

const icons: { [key: string]: ComponentType } = {};

const BuiltinElement = ({ mainType, path }: { mainType?: string; path: string }): null | React.JSX.Element => {
  const forceUpdate = useForceUpdate();
  const { addToHistory, selectElement } = use(ElementPanelContext);
  // the canvas drawer only: while choosing favorites, the tile toggles instead of inserting
  const library = use(ElementLibraryContext);
  const t = useI18n();
  const [key, folder, fileName] = useMemo(() => {
    if (mainType) {
      return [`${mainType}/${path}`, mainType, path];
    }

    const [subPath1, subPath2] = path.split('/');

    return [path, subPath1, subPath2];
  }, [path, mainType]);

  useEffect(() => {
    if (icons[key]) {
      // Force update in case icons[key] is loaded between first render and useEffect
      forceUpdate();

      return;
    }

    importIcon(key)
      .then((icon) => {
        icons[key] = icon;
        forceUpdate();
      })
      .catch((err) => {
        console.error(`Fail to load icon from '@core/app/icons/shape/${key}.svg': ${err}`);
      });
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [key]);

  const IconComponent = icons[key];
  const { onFocus, tabIndex } = useTile(key, !!IconComponent);

  if (!IconComponent) return null;

  const choosing = Boolean(library?.choosing);
  const isFavorite = choosing && library!.favoriteKeys.has(key);

  return (
    <div className={styles.cell} data-ready="true" data-tile-key={key} role="gridcell">
      <button
        aria-label={getElementName(key, folder, fileName, t)}
        aria-pressed={choosing ? isFavorite : undefined}
        className={classNames(styles.icon, { [styles.choosing]: choosing })}
        id={key}
        onClick={async () => {
          if (choosing) {
            library!.toggleFavorite({ key, kind: 'builtin' });

            return;
          }

          addToHistory({ path: { fileName, folder }, type: 'builtin' });
          await selectElement(key);
        }}
        onFocus={onFocus}
        tabIndex={tabIndex}
        type="button"
      >
        <Icon aria-hidden component={IconComponent} />
        {choosing && <FavoriteMark checked={isFavorite} />}
      </button>
    </div>
  );
};

export default BuiltinElement;

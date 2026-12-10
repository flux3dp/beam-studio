import type { ComponentType } from 'react';
import React, { use, useEffect, useMemo } from 'react';

import Icon from '@ant-design/icons';
import { sprintf } from 'sprintf-js';

import { getBuiltinLocation } from '@core/app/constants/element-panel-constants';
import { ElementPanelContext } from '@core/app/contexts/ElementPanelContext';
import useForceUpdate from '@core/helpers/use-force-update';
import useI18n from '@core/helpers/useI18n';
import type { ILang } from '@core/interfaces/ILang';

import { useTile } from '../TileGrid';

import styles from './Element.module.scss';
import importIcon from './importIcon';

const icons: { [key: string]: ComponentType } = {};

/** Names of the native basic shapes, which are drawn rather than numbered */
const getShapeName = (fileName: string, t: ILang): string | undefined => {
  const shapeNames = t.beambox.elements_panel.shape_names;

  return {
    'icon-circle': t.stamp_generator.categories.circle,
    'icon-hexagon': shapeNames.hexagon,
    'icon-octagon': shapeNames.octagon,
    'icon-pentagon': shapeNames.pentagon,
    'icon-square1': t.stamp_generator.categories.square,
    'icon-square2': shapeNames.rounded_square,
    'icon-triangle': shapeNames.triangle,
  }[fileName];
};

/** Accessible name: the shape name, or the sub-category and number, e.g. "Corner 3" */
const getElementName = (key: string, folder: string, fileName: string, t: ILang): string => {
  const lang = t.beambox.elements_panel;
  const shapeName = getShapeName(fileName, t);

  if (shapeName) return shapeName;

  const location = getBuiltinLocation(key);

  if (location) return sprintf(lang.variant_name, lang[location.subType], location.index);

  return (lang as unknown as Record<string, string>)[folder] ?? fileName;
};

const BuiltinElement = ({ mainType, path }: { mainType?: string; path: string }): null | React.JSX.Element => {
  const forceUpdate = useForceUpdate();
  const { addToHistory, selectElement } = use(ElementPanelContext);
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

  return (
    <div className={styles.cell} data-ready="true" data-tile-key={key} role="gridcell">
      <button
        aria-label={getElementName(key, folder, fileName, t)}
        className={styles.icon}
        id={key}
        onClick={async () => {
          addToHistory({ path: { fileName, folder }, type: 'builtin' });
          await selectElement(key);
        }}
        onFocus={onFocus}
        tabIndex={tabIndex}
        type="button"
      >
        <Icon aria-hidden component={IconComponent} />
      </button>
    </div>
  );
};

export default BuiltinElement;

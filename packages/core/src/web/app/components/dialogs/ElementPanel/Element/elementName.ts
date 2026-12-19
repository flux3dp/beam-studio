import { sprintf } from 'sprintf-js';

import { getBuiltinLocation, toLocaleLower } from '@core/app/constants/element-panel-constants';
import type { ILang } from '@core/interfaces/ILang';

/** Names of the native basic shapes, which are drawn rather than numbered */
const getShapeNames = (t: ILang): Record<string, string> => {
  const shapeNames = t.beambox.elements_panel.shape_names;

  return {
    'icon-circle': t.stamp_generator.categories.circle,
    'icon-hexagon': shapeNames.hexagon,
    'icon-octagon': shapeNames.octagon,
    'icon-pentagon': shapeNames.pentagon,
    'icon-square1': t.stamp_generator.categories.square,
    'icon-square2': shapeNames.rounded_square,
    'icon-triangle': shapeNames.triangle,
  };
};

/** Match the seven named native shapes without walking the numbered icon catalogue. */
export const findShapePath = (query: string, t: ILang, locale: string): string | undefined => {
  const key = toLocaleLower(query, locale);

  for (const [fileName, name] of Object.entries(getShapeNames(t))) {
    if (toLocaleLower(name.normalize('NFKC'), locale) === key) return `basic/${fileName}`;
  }

  return undefined;
};

/** Accessible name of a built-in icon: the shape name, or the sub-category and number, e.g. "Corner 3" */
export const getElementName = (key: string, folder: string, fileName: string, t: ILang): string => {
  const lang = t.beambox.elements_panel;
  const shapeName = getShapeNames(t)[fileName];

  if (shapeName) return shapeName;

  const location = getBuiltinLocation(key);

  if (location) return sprintf(lang.variant_name, lang[location.subType], location.index);

  return (lang as unknown as Record<string, string>)[folder] ?? fileName;
};

/** The same name for a canonical `folder/file` key */
export const getBuiltinKeyName = (key: string, t: ILang): string => {
  const [folder, fileName = folder] = key.split('/');

  return getElementName(key, folder, fileName, t);
};

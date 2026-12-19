import { match, P } from 'ts-pattern';

import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useStlStore } from '@core/app/stores/stlStore';
import { isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { isPhotoPlaneProjection } from '@core/app/svgedit/stl/getters';
import { getExtrusionSourceTagName } from '@core/app/svgedit/stl/sourceType';

/** The set of actions the object panel's Actions section offers for an element. */
export type ActionsPanelType = 'group' | 'image' | 'multi' | 'path' | 'shape' | 'text' | 'textpath' | 'use';

/** Which actions the Actions section shows: by tag, or by the 2D source tag of a 3D object. */
export const getActionsPanelType = (elem?: Element | null, typeOverride?: null | string): ActionsPanelType | null =>
  match(typeOverride ?? (isBitmapUse(elem) ? 'image' : elem?.tagName.toLowerCase()))
    .with(P.union('image', 'img'), (): ActionsPanelType => 'image')
    .with('text', (): ActionsPanelType => 'text')
    .with('path', (): ActionsPanelType => 'path')
    .with(P.union('rect', 'ellipse', 'circle', 'polygon', 'line'), (): ActionsPanelType => 'shape')
    .with('use', (): ActionsPanelType => 'use')
    .with('g', (): ActionsPanelType => {
      if (elem?.getAttribute('data-tempgroup') === 'true') return 'multi';

      if (elem?.getAttribute('data-textpath-g')) return 'textpath';

      return 'group';
    })
    .otherwise(() => null);

/** Array works on a 3D object made from a 2D source; Smart Nest arranges 2D shapes only. */
export const ARRAY_SUPPORTED_IN_3D = true;
export const SMART_NEST_SUPPORTED_IN_3D = false;

export interface ArrayNestAvailability {
  array: boolean;
  smartNest: boolean;
}

/**
 * What the Actions section offers enabled: Array for every type it handles, Smart Nest too except
 * for a single image on desktop (the phone panel lists it for images as well) and in 3D.
 */
export const getArrayNestAvailability = ({
  is3d = false,
  isMobile,
  type,
}: {
  is3d?: boolean;
  isMobile: boolean;
  type: ActionsPanelType | null;
}): ArrayNestAvailability => ({
  array: type !== null && (!is3d || ARRAY_SUPPORTED_IN_3D),
  smartNest: type !== null && (!is3d || SMART_NEST_SUPPORTED_IN_3D) && (type !== 'image' || isMobile),
});

/** For the current selection, handed to the Actions section the way ObjectPanel does it. */
export const getSelectionArrayNestAvailability = (isMobile: boolean): ArrayNestAvailability => {
  const { nodeType, selectedElement: elem } = useSelectedElementStore.getState();
  const none = { array: false, smartNest: false };

  if (!elem) return none;

  // several 3D objects side by side get the STL actions only
  if (nodeType === 'stl_multi') return none;

  if (nodeType === 'stl') {
    // a photo turned into a point cloud is no image any more
    const isPhotoCloud = useStlStore.getState().objects[elem.id]?.kind === 'point-cloud';
    const sourceType = isPhotoPlaneProjection(elem) ? (isPhotoCloud ? null : 'image') : getExtrusionSourceTagName(elem);

    if (!sourceType) return none;

    return getArrayNestAvailability({ is3d: true, isMobile, type: getActionsPanelType(elem, sourceType) });
  }

  return getArrayNestAvailability({ isMobile, type: getActionsPanelType(elem) });
};

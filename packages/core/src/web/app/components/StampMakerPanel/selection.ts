import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import { PHOTO_3D_ATTR, STL_ATTR } from '@core/app/svgedit/stl/constants';
import { is3dProjection } from '@core/app/svgedit/stl/getters';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';

export function stampMembers(element: SVGElement): SVGElement[] {
  if (element.getAttribute('data-tempgroup') !== 'true') return [element];

  return [...element.children].filter(
    (child) => child.localName !== 'title' && !child.hasAttribute('data-imageborder'),
  ) as SVGElement[];
}

export function canMakeStamp(element: null | SVGElement | undefined): element is SVGGraphicsElement {
  if (!element || !element.matches('image, use, text, path, rect, ellipse, circle, line, polygon, polyline, g, svg')) {
    return false;
  }

  const locked = '.lock, [data-lock="true"]';

  // Applying a stamp removes the selected group and all of its children.
  if (element.closest(locked) || element.querySelector(`${locked}, [${STL_ATTR.marker}], [${PHOTO_3D_ATTR.marker}]`)) {
    return false;
  }

  const members = stampMembers(element);

  return (
    members.length > 0 &&
    members.every((member) => {
      if (is3dProjection(member)) return false;

      const layer = getObjectLayer(member)?.elem;

      return (
        !!layer &&
        !layer.matches('[display="none"],[data-lock="true"],.lock') &&
        laserModules.has(getData(layer, 'module')!)
      );
    })
  );
}

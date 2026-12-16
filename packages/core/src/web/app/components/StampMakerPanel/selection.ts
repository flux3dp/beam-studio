import { laserModules } from '@core/app/constants/layer-module/layer-modules';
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

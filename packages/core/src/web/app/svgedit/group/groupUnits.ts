import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import NS from '../../constants/namespaces';
import { rememberLayerPosition, returnToLayer } from '../selection/originalLayer';

import { expandToGroups, splitIntoUnits } from './crossLayerGroup';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

/**
 * For an operation that moves and rotates elements one by one (Smart Nest): puts the members of
 * each cross-layer group into a transient <g>, so that the group is placed as one object, the way
 * a <g> group is. `unwrap` applies what happened to the <g> to the members and puts them back.
 */
export const wrapGroupsAsUnits = (elems: Element[]): { elems: Element[]; unwrap: () => void } => {
  const wrappers: SVGGElement[] = [];
  // whole groups: the caller may have left out the members in hidden or locked layers
  const units = splitIntoUnits(expandToGroups(elems)).map((unit) => {
    if (unit.length === 1) return unit[0];

    const wrapper = document.createElementNS(NS.SVG, 'g') as SVGGElement;

    wrapper.id = svgCanvas.getNextId();
    unit[0].parentNode!.appendChild(wrapper);
    unit.forEach((member) => {
      rememberLayerPosition(member);
      wrapper.appendChild(member);
    });
    wrappers.push(wrapper);

    return wrapper;
  });

  const unwrap = () => {
    wrappers.forEach((wrapper) => {
      svgCanvas.pushGroupProperties(wrapper, false);
      // from the last one, so that a member finds the sibling it has to go in front of
      Array.from(wrapper.children).reverse().forEach(returnToLayer);
      wrapper.remove();
    });
    wrappers.length = 0;
  };

  return { elems: units, unwrap };
};

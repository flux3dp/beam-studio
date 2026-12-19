/**
 * Save selection: which canvas selections can become saved artwork, and the detached snapshot of
 * one that can. Reading never changes the selection: the members of a temporary multi-select
 * group are inspected where they are, without ungrouping them (SelectionManager's ungroup flag
 * would), and nothing is copied to the clipboard.
 */
import NS from '@core/app/constants/namespaces';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import { isNounProjectElement, NOUN_PROJECT_SELECTOR } from '@core/app/svgedit/utils/nounProject';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';

import { MAX_FRAGMENT_BYTES } from './constants';
import type { FragmentIssue } from './fragment';
import { isTransform, serializeFragment, toFragmentElement, utf8Length } from './fragment';
import { isUsableLaserLayer, layerFrame, prependFrame } from './layers';
import type { ArtworkBounds } from './types';

/** Why a selection cannot be saved; each has its own instruction */
export type SelectionIssue = 'empty' | 'layer' | 'too_large' | FragmentIssue;

export interface SelectionSnapshot {
  bounds: ArtworkBounds;
  markup: string;
}

/** The selected objects themselves: the members of a temporary multi-select group, not the group */
export const getSelectionMembers = (selectedElement: Element | null, selectedElements: Element[]): Element[] => {
  if (!selectedElement) return [];

  if (selectedElement.getAttribute('data-tempgroup') === 'true') {
    return Array.from(selectedElement.children).filter((elem) => elem.getAttribute('data-imageborder') !== 'true');
  }

  return selectedElements.length ? selectedElements : [selectedElement];
};

const hasProtectedArtwork = (members: Element[]): boolean =>
  members.some((member) => isNounProjectElement(member) || Boolean(member.querySelector(NOUN_PROJECT_SELECTOR)));

const hasText = (members: Element[]): boolean =>
  members.some(
    (member) =>
      ['text', 'textPath', 'tspan'].includes(member.tagName) ||
      member.getAttribute('data-textpath-g') ||
      member.querySelector('text, tspan, textPath'),
  );

/**
 * Checks the selection without copying anything. Protected (Noun Project) artwork is looked for
 * on the members, their ancestors and their descendants before anything else.
 */
export const checkSelection = (members: Element[]): null | SelectionIssue => {
  if (members.length === 0) return 'empty';

  if (hasProtectedArtwork(members)) return 'protected';

  if (hasText(members)) return 'text';

  const layers = new Set(members.map((member) => getObjectLayer(member as SVGElement)?.elem ?? null));

  if (layers.size !== 1 || !isUsableLaserLayer([...layers][0])) return 'layer';

  return null;
};

/**
 * A detached snapshot of the selection: one shape, one group, or a new group holding the members
 * of a multi-selection (the canvas keeps them ungrouped). Geometry stays in the scene units of
 * the document it came from; `bounds` is its visual extent there, rotation included.
 */
export const captureSelection = (
  selectedElement: Element | null,
  selectedElements: Element[],
): { issue: SelectionIssue } | { snapshot: SelectionSnapshot } => {
  const members = getSelectionMembers(selectedElement, selectedElements);
  const issue = checkSelection(members);

  if (issue) return { issue };

  const isMulti = members.length > 1;
  let root: Element;

  if (isMulti) {
    root = document.createElementNS(NS.SVG, 'g');

    // the temporary group may still carry the transform of a move or rotation in progress
    const transform = selectedElement?.getAttribute('transform');

    if (transform) {
      if (!isTransform(transform)) return { issue: 'unsupported' };

      root.setAttribute('transform', transform);
    }

    for (const member of members) {
      const result = toFragmentElement(member);

      if ('issue' in result) return result;

      root.appendChild(result.element);
    }
  } else {
    const result = toFragmentElement(members[0]);

    if ('issue' in result) return result;

    root = result.element;
  }

  const live = (isMulti ? selectedElement : members[0]) as SVGGraphicsElement;
  const layer = live.parentElement;
  let parentMatrix: DOMMatrix | undefined;

  if (layer instanceof SVGElement && layer.classList.contains('layer')) {
    try {
      parentMatrix = layerFrame(layer);
    } catch {
      return { issue: 'unsupported' };
    }

    if (parentMatrix) root.setAttribute('transform', prependFrame(root, parentMatrix));
  }

  const markup = serializeFragment(root);

  if (utf8Length(markup) > MAX_FRAGMENT_BYTES) return { issue: 'too_large' };

  const { height, width, x, y } = getBBox(live, { ignoreRotation: false, parentMatrix, useShapeBounds: true });

  if (![height, width, x, y].every(Number.isFinite)) return { issue: 'unsupported' };

  return { snapshot: { bounds: { height, width, x, y }, markup } };
};

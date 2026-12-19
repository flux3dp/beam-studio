// Cross-layer groups: members stay in their own layers and share a group id in an attribute.
// See docs/prd/cross-layer-group.md.

import { getCanvasLayerSelector, isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';

export const GROUP_IDS_ATTR = 'data-group-ids';
export const GROUP_ANGLES_ATTR = 'data-group-angles';

/** Group ids of an element, outermost first. */
export const getGroupIds = (elem: Element): string[] =>
  elem.getAttribute(GROUP_IDS_ATTR)?.split(' ').filter(Boolean) ?? [];

export const setGroupIds = (elem: Element, ids: string[]): void => {
  if (ids.length > 0) elem.setAttribute(GROUP_IDS_ATTR, ids.join(' '));
  else elem.removeAttribute(GROUP_IDS_ATTR);
};

export const normalizeAngle = (angle: number): number => {
  const res = angle % 360;

  if (res > 180) return res - 360;

  return res <= -180 ? res + 360 : res;
};

/**
 * How far each of the element's groups has been rotated since it was made, in the order of its
 * group ids. Kept on every member, since a group has no element of its own. Only the angle field
 * uses it: the rotation itself is applied to the members right away.
 */
const getGroupAngles = (elem: Element): number[] => {
  const angles = elem.getAttribute(GROUP_ANGLES_ATTR)?.split(' ').map(Number) ?? [];

  return getGroupIds(elem).map((_, i) => angles[i] || 0);
};

const setGroupAngles = (elem: Element, angles: number[]): void => {
  if (angles.some(Boolean)) elem.setAttribute(GROUP_ANGLES_ATTR, angles.join(' '));
  else elem.removeAttribute(GROUP_ANGLES_ATTR);
};

// Random rather than counted: a file imported into an open document brings its own ids along.
export const newGroupId = (): string => `xg_${Math.random().toString(36).slice(2, 10)}`;

/**
 * One new id per group also held on another canvas, shared across the entire edit. An edit
 * can commit a split at any nesting depth, including a singleton that would otherwise rejoin
 * an incompatible group. Moving layers alone never calls this.
 */
export const getSplitGroupReplacements = (seed = newGroupId()): Map<string, string> => {
  const replacements = new Map<string, string>();

  if (!getCanvasLayerSelector()) return replacements;

  const holders = document.getElementById('svgcontent')?.querySelectorAll(`:scope > g.layer > [${GROUP_IDS_ATTR}]`);

  holders?.forEach((member) => {
    if (isLayerOnCanvas(member.parentElement!)) return;

    getGroupIds(member).forEach((id) => {
      if (!replacements.has(id)) replacements.set(id, `${seed}_${replacements.size}`);
    });
  });

  return replacements;
};

const detachSplitGroups = (elem: Element, replacements: Map<string, string>): void => {
  if (!replacements.size) return;

  const ids = getGroupIds(elem);

  if (ids.some((id) => replacements.has(id))) {
    setGroupIds(
      elem,
      ids.map((id) => replacements.get(id) ?? id),
    );
  }
};

/** Puts the element into a new outermost group. */
export const enterGroup = (elem: Element, id: string, replacements = getSplitGroupReplacements(id)): void => {
  detachSplitGroups(elem, replacements);

  const angles = getGroupAngles(elem);

  setGroupIds(elem, [id, ...getGroupIds(elem)]);
  setGroupAngles(elem, [0, ...angles]);
};

/** Takes the element out of the group. The group one level in takes over its angle, as a <g> inside an ungrouped <g> does. */
export const leaveGroup = (elem: Element, id: string, replacements = getSplitGroupReplacements()): void => {
  const ids = getGroupIds(elem);
  const angles = getGroupAngles(elem);
  const index = ids.indexOf(id);

  if (index < 0) return;

  const [angle] = angles.splice(index, 1);

  ids.splice(index, 1);

  if (index < angles.length) angles[index] = normalizeAngle(angles[index] + angle);

  setGroupIds(elem, ids);
  setGroupAngles(elem, angles);
  detachSplitGroups(elem, replacements);
};

export const rotateGroup = (
  elem: Element,
  id: string,
  delta: number,
  replacements = getSplitGroupReplacements(),
): void => {
  const angles = getGroupAngles(elem);
  const index = getGroupIds(elem).indexOf(id);

  if (index < 0) return;

  angles[index] = normalizeAngle(angles[index] + delta);
  setGroupAngles(elem, angles);

  if (delta) detachSplitGroups(elem, replacements);
};

/**
 * Every element holding the id, at any nesting level of its id list. Only direct children of a
 * layer or of the temporary group count: an element that was wrapped into another object
 * afterwards (text on path, a <g>) is no longer a member.
 *
 * Only the active canvas counts: all canvases share one #svgcontent, and a group never reaches
 * across them. When a member's layer is moved to another canvas, each canvas sees its own part as
 * a group (or as no group, with one member left). The ids are untouched, so moving the layer back
 * or undoing the move makes it one group again.
 */
const queryMembers = (holder: string): Element[] => {
  const selector = `:scope > g.layer${getCanvasLayerSelector()} > ${holder}, :scope > g[data-tempgroup] > ${holder}`;

  return Array.from(document.getElementById('svgcontent')?.querySelectorAll(selector) ?? []);
};

export const getGroupMembers = (id: string): Element[] => queryMembers(`[${GROUP_IDS_ATTR}~="${id}"]`);

// Selecting all placements of a dense SVG must not scan the canvas twice per path.
// This index lives for one synchronous selection, so moving a layer or undoing a
// change never needs to invalidate it.
function indexMembers() {
  const groups = new Map<string, Element[]>();

  for (const member of queryMembers(`[${GROUP_IDS_ATTR}]`)) {
    for (const id of getGroupIds(member)) {
      const members = groups.get(id) ?? [];

      if (members.at(-1) !== member) members.push(member);

      groups.set(id, members);
    }
  }

  return groups;
}

/** For an operation that replaces an element with a new one: the new one takes its place in the group. */
export const copyGroupIds = (from: Element, to: Element): void => {
  const angles = getGroupAngles(from);

  setGroupIds(to, getGroupIds(from));
  setGroupAngles(to, angles);
};

/**
 * The outermost group the element really belongs to. An id held by fewer than two elements is
 * treated as absent, so nothing has to clean up after a deleted member or layer.
 */
export const getOutermostGroupId = (elem: Element): null | string =>
  getGroupIds(elem).find((id) => getGroupMembers(id).length > 1) ?? null;

/**
 * Adds all members of each element's outermost group to the list, those in locked or hidden layers
 * included: such a layer only keeps its objects from being picked directly.
 */
export const expandToGroups = (elems: Element[]): Element[] => {
  const result = new Set<Element>(elems);

  const expanded = new Set<string>();
  const groups = elems.length > 32 && elems.some((elem) => elem.hasAttribute(GROUP_IDS_ATTR)) ? indexMembers() : null;

  for (const elem of elems) {
    for (const id of getGroupIds(elem)) {
      if (expanded.has(id)) break;

      const members = groups ? groups.get(id) : getGroupMembers(id);

      if (!members || members.length < 2) continue;

      expanded.add(id);
      members.forEach((member) => result.add(member));
      break;
    }
  }

  return Array.from(result);
};

/**
 * The id of the group when the elements are exactly one outermost group, else null. This is the
 * condition for offering Ungroup on a multi-selection.
 */
export const getWholeGroupId = (elems: Element[]): null | string => {
  const id = elems[0] ? getOutermostGroupId(elems[0]) : null;

  if (!id) return null;

  const members = getGroupMembers(id);

  return members.length === elems.length && members.every((member) => elems.includes(member)) ? id : null;
};

/** The cross-layer group that the temporary group holds, when it holds exactly one. */
export const getSelectedGroup = (tempGroup: Element): null | { id: string; members: Element[] } => {
  const members = Array.from(tempGroup.children).filter((child) => !child.hasAttribute('data-imageborder'));
  const id = getWholeGroupId(members);

  return id ? { id, members } : null;
};

/** The remembered angle of the selected cross-layer group, 0 for any other selection. */
export const getSelectedGroupAngle = (selected: Element): number => {
  const group = getSelectedGroup(selected);

  return group ? getGroupAngles(group.members[0])[getGroupIds(group.members[0]).indexOf(group.id)] : 0;
};

/** The angle to show while the temporary group itself is turned by `angle`. */
export const addSelectedGroupAngle = (selected: Element, angle: number): number => {
  const groupAngle = getSelectedGroupAngle(selected);

  return groupAngle ? normalizeAngle(angle + groupAngle) : angle;
};

/**
 * Splits the elements into the objects the user sees: the members of one outermost cross-layer
 * group together, every other element alone. In order of first appearance.
 */
export const splitIntoUnits = <T extends Element>(elems: T[]): T[][] => {
  const unitById = new Map<string, T[]>();
  const units: T[][] = [];
  // As in expandToGroups, index large grouped selections once per operation.
  const groups = elems.length > 32 && elems.some((elem) => elem.hasAttribute(GROUP_IDS_ATTR)) ? indexMembers() : null;

  elems.forEach((elem) => {
    const id = groups ? getGroupIds(elem).find((key) => (groups.get(key)?.length ?? 0) > 1) : getOutermostGroupId(elem);
    const unit = id ? unitById.get(id) : undefined;

    if (unit) {
      unit.push(elem);

      return;
    }

    const newUnit = [elem];

    if (id) unitById.set(id, newUnit);

    units.push(newUnit);
  });

  return units;
};

/**
 * Records a turn of all the elements together on each outermost group that is among them whole:
 * alone, next to other objects in a multi-selection, or as one object of Smart Nest. Returns the
 * members with the attribute value they had, for the undo command.
 */
export const rotateWholeGroups = (
  elems: Element[],
  angle: number,
): Array<{ elem: Element; oldAngles: null | string; oldIds: null | string }> => {
  let replacements: Map<string, string> | undefined;

  return splitIntoUnits(elems).flatMap((unit) => {
    const id = getWholeGroupId(unit);

    if (!id) return [];

    replacements ??= getSplitGroupReplacements();

    return unit.map((elem) => {
      const oldAngles = elem.getAttribute(GROUP_ANGLES_ATTR);
      const oldIds = elem.getAttribute(GROUP_IDS_ATTR);

      rotateGroup(elem, id, angle, replacements);

      return { elem, oldAngles, oldIds };
    });
  });
};

/** A reflection reverses every remembered turn, including nested groups. */
export const reflectGroupAngles = (elems: Element[]) => {
  let replacements: Map<string, string> | undefined;

  return elems.flatMap((elem) => {
    const oldAngles = elem.getAttribute(GROUP_ANGLES_ATTR);

    if (!oldAngles) return [];

    const oldIds = elem.getAttribute(GROUP_IDS_ATTR);

    replacements ??= getSplitGroupReplacements();
    setGroupAngles(
      elem,
      getGroupAngles(elem).map((angle) => normalizeAngle(-angle)),
    );
    detachSplitGroups(elem, replacements);

    return [{ elem, oldAngles, oldIds }];
  });
};

/**
 * Gives the elements fresh group ids so that copies do not join the group they were copied from.
 * One old id maps to one new id within a call, which keeps nested structure intact.
 */
export const remapGroupIds = (elems: Element[]): void => {
  const idMap = new Map<string, string>();

  elems.forEach((elem) => {
    const ids = getGroupIds(elem);

    if (ids.length === 0) return;

    setGroupIds(
      elem,
      ids.map((id) => {
        if (!idMap.has(id)) idMap.set(id, newGroupId());

        return idMap.get(id)!;
      }),
    );
  });
};

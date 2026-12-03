// Cross-layer groups: members stay in their own layers and share a group id in an attribute.
// See docs/prd/cross-layer-group.md.

export const GROUP_IDS_ATTR = 'data-group-ids';

/** Group ids of an element, outermost first. */
export const getGroupIds = (elem: Element): string[] =>
  elem.getAttribute(GROUP_IDS_ATTR)?.split(' ').filter(Boolean) ?? [];

export const setGroupIds = (elem: Element, ids: string[]): void => {
  if (ids.length > 0) elem.setAttribute(GROUP_IDS_ATTR, ids.join(' '));
  else elem.removeAttribute(GROUP_IDS_ATTR);
};

// Random rather than counted: a file imported into an open document brings its own ids along.
export const newGroupId = (): string => `xg_${Math.random().toString(36).slice(2, 10)}`;

/**
 * Every element holding the id, at any nesting level of its id list. Only direct children of a
 * layer or of the temporary group count: an element that was wrapped into another object
 * afterwards (text on path, a <g>) is no longer a member.
 */
export const getGroupMembers = (id: string): Element[] => {
  const holder = `[${GROUP_IDS_ATTR}~="${id}"]`;
  const selector = `:scope > g.layer > ${holder}, :scope > g[data-tempgroup] > ${holder}`;

  return Array.from(document.getElementById('svgcontent')?.querySelectorAll(selector) ?? []);
};

/** For an operation that replaces an element with a new one: the new one takes its place in the group. */
export const copyGroupIds = (from: Element, to: Element): void => setGroupIds(to, getGroupIds(from));

/**
 * The outermost group the element really belongs to. An id held by fewer than two elements is
 * treated as absent, so nothing has to clean up after a deleted member or layer.
 */
export const getOutermostGroupId = (elem: Element): null | string =>
  getGroupIds(elem).find((id) => getGroupMembers(id).length > 1) ?? null;

// A member that is already in the temporary group has no layer ancestor and counts as unlocked.
const isInLockedLayer = (elem: Element): boolean => elem.closest('g.layer')?.getAttribute('data-lock') === 'true';

/**
 * Adds all members of each element's outermost group to the list.
 * @param forTransform leave out members whose layer is locked (selection and transform);
 * membership writes (group / ungroup) pass false and get every member.
 */
export const expandToGroups = (elems: Element[], { forTransform }: { forTransform: boolean }): Element[] => {
  const result = new Set<Element>(elems);

  elems.forEach((elem) => {
    const outermostId = getOutermostGroupId(elem);

    if (!outermostId) return;

    getGroupMembers(outermostId).forEach((member) => {
      if (forTransform && isInLockedLayer(member)) return;

      result.add(member);
    });
  });

  return Array.from(result);
};

/**
 * The id of the group when the elements are exactly one outermost group (its members outside
 * locked layers), else null. This is the condition for offering Ungroup on a multi-selection.
 */
export const getWholeGroupId = (elems: Element[]): null | string => {
  const id = elems[0] ? getOutermostGroupId(elems[0]) : null;

  if (!id) return null;

  const members = getGroupMembers(id).filter((member) => !isInLockedLayer(member));

  return members.length === elems.length && members.every((member) => elems.includes(member)) ? id : null;
};

/**
 * Splits the elements into the objects the user sees: the members of one outermost cross-layer
 * group together, every other element alone. In order of first appearance.
 */
export const splitIntoUnits = <T extends Element>(elems: T[]): T[][] => {
  const unitById = new Map<string, T[]>();
  const units: T[][] = [];

  elems.forEach((elem) => {
    const id = getOutermostGroupId(elem);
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

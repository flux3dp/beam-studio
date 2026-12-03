import {
  expandToGroups,
  getGroupIds,
  getGroupMembers,
  getOutermostGroupId,
  getWholeGroupId,
  remapGroupIds,
  setGroupIds,
  splitIntoUnits,
} from './crossLayerGroup';

const el = (id: string) => document.getElementById(id)!;
const ids = (elems: Element[]) => elems.map((e) => e.id).sort();

describe('crossLayerGroup', () => {
  beforeEach(() => {
    // outer = {a1, b1, b2}, inner = {a1, b1}; a2 is ungrouped; c1 holds an id nobody else has
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer" id="layerA">
          <rect id="a1" data-group-ids="outer inner" />
          <rect id="a2" />
        </g>
        <g class="layer" id="layerB">
          <rect id="b1" data-group-ids="outer inner" />
          <rect id="b2" data-group-ids="outer" />
        </g>
        <g class="layer" id="layerC">
          <rect id="c1" data-group-ids="alone" />
        </g>
      </svg>`;
  });

  test('getGroupIds and setGroupIds', () => {
    expect(getGroupIds(el('a1'))).toEqual(['outer', 'inner']);
    expect(getGroupIds(el('a2'))).toEqual([]);

    setGroupIds(el('a2'), ['x', 'y']);
    expect(el('a2').getAttribute('data-group-ids')).toBe('x y');

    setGroupIds(el('a2'), []);
    expect(el('a2').hasAttribute('data-group-ids')).toBe(false);
  });

  test('getGroupMembers matches the id at any level, as a whole token', () => {
    expect(ids(getGroupMembers('outer'))).toEqual(['a1', 'b1', 'b2']);
    expect(ids(getGroupMembers('inner'))).toEqual(['a1', 'b1']);
    expect(getGroupMembers('out')).toEqual([]);

    // in the temporary group it is still a member, wrapped into another object it is not
    const tempGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    tempGroup.setAttribute('data-tempgroup', 'true');
    el('svgcontent').appendChild(tempGroup);
    tempGroup.appendChild(el('a1'));
    expect(ids(getGroupMembers('inner'))).toEqual(['a1', 'b1']);

    const wrapper = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    el('layerA').appendChild(wrapper);
    wrapper.appendChild(el('a1'));
    expect(ids(getGroupMembers('inner'))).toEqual(['b1']);
  });

  test('getOutermostGroupId ignores an id held by fewer than two elements', () => {
    expect(getOutermostGroupId(el('a1'))).toBe('outer');
    expect(getOutermostGroupId(el('a2'))).toBeNull();
    expect(getOutermostGroupId(el('c1'))).toBeNull();

    // the outer group lost its other members: the inner one is what is left
    el('b2').remove();
    setGroupIds(el('b1'), ['inner']);
    expect(getOutermostGroupId(el('a1'))).toBe('inner');
  });

  describe('expandToGroups', () => {
    test('adds the members of the outermost group', () => {
      expect(ids(expandToGroups([el('a1')], { forTransform: true }))).toEqual(['a1', 'b1', 'b2']);
      expect(ids(expandToGroups([el('b2')], { forTransform: true }))).toEqual(['a1', 'b1', 'b2']);
    });

    test('keeps ungrouped elements and does not duplicate', () => {
      expect(ids(expandToGroups([el('a2'), el('c1')], { forTransform: true }))).toEqual(['a2', 'c1']);
      expect(ids(expandToGroups([el('a1'), el('a2'), el('b1')], { forTransform: true }))).toEqual([
        'a1',
        'a2',
        'b1',
        'b2',
      ]);
    });

    test('leaves out members of a locked layer only for a transform', () => {
      el('layerB').setAttribute('data-lock', 'true');

      expect(ids(expandToGroups([el('a1')], { forTransform: true }))).toEqual(['a1']);
      expect(ids(expandToGroups([el('a1')], { forTransform: false }))).toEqual(['a1', 'b1', 'b2']);
    });

    test('includes members of a hidden layer', () => {
      el('layerB').setAttribute('display', 'none');

      expect(ids(expandToGroups([el('a1')], { forTransform: true }))).toEqual(['a1', 'b1', 'b2']);
    });
  });

  test('getWholeGroupId needs exactly the unlocked members of one outermost group', () => {
    expect(getWholeGroupId([el('a1'), el('b1'), el('b2')])).toBe('outer');
    expect(getWholeGroupId([el('a1'), el('b1')])).toBeNull();
    expect(getWholeGroupId([el('a1'), el('b1'), el('b2'), el('a2')])).toBeNull();
    expect(getWholeGroupId([el('a2'), el('c1')])).toBeNull();
    expect(getWholeGroupId([])).toBeNull();

    el('layerA').setAttribute('data-lock', 'true');
    expect(getWholeGroupId([el('b1'), el('b2')])).toBe('outer');
  });

  test('splitIntoUnits keeps a group together and everything else apart', () => {
    const units = splitIntoUnits([el('a2'), el('b1'), el('c1'), el('a1'), el('b2')]);

    expect(units.map(ids)).toEqual([['a2'], ['a1', 'b1', 'b2'], ['c1']]);
  });

  test('remapGroupIds gives a copy its own ids and keeps the nesting', () => {
    const copies = ['a1', 'b1', 'b2'].map((id) => el(id).cloneNode(true) as Element);

    remapGroupIds(copies);

    const [a1, b1, b2] = copies.map(getGroupIds);

    expect(a1).toEqual(b1);
    expect(a1).toHaveLength(2);
    expect(b2).toEqual([a1[0]]);
    expect(a1).not.toContain('outer');
    expect(a1).not.toContain('inner');
    expect(a1[0]).not.toBe(a1[1]);
    // the originals are untouched
    expect(getGroupIds(el('a1'))).toEqual(['outer', 'inner']);
  });
});

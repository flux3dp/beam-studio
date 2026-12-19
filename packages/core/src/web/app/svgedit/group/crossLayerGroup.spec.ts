import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import {
  addSelectedGroupAngle,
  copyGroupIds,
  enterGroup,
  expandToGroups,
  getGroupIds,
  getGroupMembers,
  getOutermostGroupId,
  getSelectedGroupAngle,
  getSplitGroupReplacements,
  getWholeGroupId,
  leaveGroup,
  reflectGroupAngles,
  remapGroupIds,
  rotateGroup,
  rotateWholeGroups,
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

  test('reflecting a group reverses both outer and nested turns and records originals', () => {
    const group = [el('a1'), el('b1'), el('b2')];

    rotateWholeGroups(group, 30);
    rotateGroup(el('a1'), 'inner', -45);
    rotateGroup(el('b1'), 'inner', -45);

    const changes = reflectGroupAngles([...group, el('a2')]);

    expect(changes.map(({ oldAngles }) => oldAngles)).toEqual(['30 -45', '30 -45', '30']);
    expect(el('a1')).toHaveAttribute('data-group-angles', '-30 45');
    expect(el('b1')).toHaveAttribute('data-group-angles', '-30 45');
    expect(el('b2')).toHaveAttribute('data-group-angles', '-30');
    expect(el('a2')).not.toHaveAttribute('data-group-angles');
    reflectGroupAngles(group);
    expect(el('a1')).toHaveAttribute('data-group-angles', '30 -45');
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
    test('indexes large imports once, preserving seed order and ignoring singleton ancestors', () => {
      const seeds = Array.from({ length: 40 }, (_, i) => {
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

        setGroupIds(rect, [`alone-${i}`, 'inner']);
        el('layerA').appendChild(rect);

        return rect;
      });
      const root = el('svgcontent');
      const query = jest.spyOn(root, 'querySelectorAll');

      try {
        expect(expandToGroups(seeds)).toEqual([...seeds, el('a1'), el('b1')]);
        expect(query).toHaveBeenCalledTimes(1);
        setGroupIds(el('a1'), []);
        expect(expandToGroups(seeds)).toEqual([...seeds, el('b1')]);
      } finally {
        query.mockRestore();
      }
    });

    test('adds the members of the outermost group', () => {
      expect(ids(expandToGroups([el('a1')]))).toEqual(['a1', 'b1', 'b2']);
      expect(ids(expandToGroups([el('b2')]))).toEqual(['a1', 'b1', 'b2']);
    });

    test('keeps ungrouped elements and does not duplicate', () => {
      expect(ids(expandToGroups([el('a2'), el('c1')]))).toEqual(['a2', 'c1']);
      expect(ids(expandToGroups([el('a1'), el('a2'), el('b1')]))).toEqual(['a1', 'a2', 'b1', 'b2']);
    });

    test('includes members of a locked or hidden layer', () => {
      el('layerB').setAttribute('data-lock', 'true');
      el('layerC').setAttribute('display', 'none');
      el('c1').setAttribute('data-group-ids', 'outer');

      expect(ids(expandToGroups([el('a1')]))).toEqual(['a1', 'b1', 'b2', 'c1']);
    });
  });

  test('getWholeGroupId needs exactly the members of one outermost group', () => {
    expect(getWholeGroupId([el('a1'), el('b1'), el('b2')])).toBe('outer');
    expect(getWholeGroupId([el('a1'), el('b1')])).toBeNull();
    expect(getWholeGroupId([el('a1'), el('b1'), el('b2'), el('a2')])).toBeNull();
    expect(getWholeGroupId([el('a2'), el('c1')])).toBeNull();
    expect(getWholeGroupId([])).toBeNull();

    el('layerA').setAttribute('data-lock', 'true');
    expect(getWholeGroupId([el('b1'), el('b2')])).toBeNull();
    expect(getWholeGroupId([el('a1'), el('b1'), el('b2')])).toBe('outer');
  });

  test('bulk arrangement resolves group members once and recomputes them after a change', () => {
    const members = Array.from({ length: 80 }, () => {
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

      rect.setAttribute('data-group-ids', 'active');
      el('layerA').appendChild(rect);

      return rect;
    });
    const query = jest.spyOn(el('svgcontent'), 'querySelectorAll');

    try {
      expect(splitIntoUnits(members)).toHaveLength(1);
      expect(query).toHaveBeenCalledTimes(1);
      members[0].removeAttribute('data-group-ids');
      expect(splitIntoUnits(members)).toHaveLength(2);
      expect(query).toHaveBeenCalledTimes(2);
    } finally {
      query.mockRestore();
    }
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

  describe('group angles', () => {
    const angles = (id: string) => el(id).getAttribute('data-group-angles');

    test('rotateGroup adds to the angle of that group only and wraps into (-180, 180]', () => {
      rotateGroup(el('a1'), 'outer', 170);
      expect(angles('a1')).toBe('170 0');

      rotateGroup(el('a1'), 'outer', 30);
      expect(angles('a1')).toBe('-160 0');

      rotateGroup(el('a1'), 'inner', 45);
      expect(angles('a1')).toBe('-160 45');

      // back to 0 everywhere leaves no attribute behind
      rotateGroup(el('a1'), 'outer', 160);
      rotateGroup(el('a1'), 'inner', -45);
      expect(angles('a1')).toBeNull();
    });

    test('enterGroup starts the new outermost group at 0', () => {
      rotateGroup(el('a1'), 'outer', 30);
      enterGroup(el('a1'), 'top');

      expect(getGroupIds(el('a1'))).toEqual(['top', 'outer', 'inner']);
      expect(angles('a1')).toBe('0 30 0');
    });

    test('leaveGroup hands the angle to the group one level in', () => {
      rotateGroup(el('a1'), 'outer', 30);
      rotateGroup(el('a1'), 'inner', 10);
      rotateGroup(el('b2'), 'outer', 30);

      leaveGroup(el('a1'), 'outer');
      leaveGroup(el('b2'), 'outer');

      expect(getGroupIds(el('a1'))).toEqual(['inner']);
      expect(angles('a1')).toBe('40');
      expect(el('b2').hasAttribute('data-group-ids')).toBe(false);
      expect(angles('b2')).toBeNull();
    });

    test('rotateWholeGroups records the turn on a whole group, also next to other objects', () => {
      // the reviewer's case: a group turned together with an ungrouped object
      const changed = rotateWholeGroups([el('a1'), el('b1'), el('b2'), el('a2')], 30);

      expect(['a1', 'b1', 'b2'].map(angles)).toEqual(['30 0', '30 0', '30']);
      expect(angles('a2')).toBeNull();
      expect(changed).toEqual(
        ['a1', 'b1', 'b2'].map((id) => ({
          elem: el(id),
          oldAngles: null,
          oldIds: el(id).getAttribute('data-group-ids'),
        })),
      );
    });

    test('rotateWholeGroups leaves a group alone when only part of it is turned', () => {
      expect(rotateWholeGroups([el('a1'), el('b1'), el('a2')], 30)).toEqual([]);
      expect(angles('a1')).toBeNull();
    });

    test('copyGroupIds copies the angles too', () => {
      rotateGroup(el('a1'), 'outer', 30);
      copyGroupIds(el('a1'), el('a2'));

      expect(angles('a2')).toBe('30 0');
    });

    test('the selected group angle is read only when the temporary group is one whole group', () => {
      ['a1', 'b1', 'b2'].forEach((id) => rotateGroup(el(id), 'outer', 30));

      const tempGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      tempGroup.setAttribute('data-tempgroup', 'true');
      el('svgcontent').appendChild(tempGroup);
      tempGroup.append(el('a1'), el('b1'), el('b2'));

      expect(getSelectedGroupAngle(tempGroup)).toBe(30);
      expect(addSelectedGroupAngle(tempGroup, 160)).toBe(-170);

      // with another object the selection is a plain multi-selection again
      tempGroup.append(el('a2'));
      expect(getSelectedGroupAngle(tempGroup)).toBe(0);
      expect(addSelectedGroupAngle(tempGroup, 200)).toBe(200);

      // a single element is not a temporary group at all
      expect(getSelectedGroupAngle(el('c1'))).toBe(0);
    });
  });
});

describe('crossLayerGroup on a multi-canvas document', () => {
  const { activeCanvasId, canvases } = useCanvasesStore.getState();

  beforeEach(() => {
    // one group whose layers ended up on two canvases (a layer was moved to "back")
    useCanvasesStore.setState({
      activeCanvasId: 'c0',
      canvases: [
        { id: 'c0', name: 'Front' },
        { id: 'back', name: 'Back' },
      ],
    });
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer" id="layerA">
          <rect id="a1" data-group-ids="g" />
          <rect id="a2" data-group-ids="g" />
        </g>
        <g class="layer" id="layerB" data-canvas-id="back">
          <rect id="b1" data-group-ids="g" />
          <rect id="b2" data-group-ids="g" />
        </g>
      </svg>`;
  });

  afterEach(() => {
    useCanvasesStore.setState({ activeCanvasId, canvases });
  });

  test('each canvas sees only its own members', () => {
    expect(ids(getGroupMembers('g'))).toEqual(['a1', 'a2']);
    expect(ids(expandToGroups([el('a1')]))).toEqual(['a1', 'a2']);

    useCanvasesStore.setState({ activeCanvasId: 'back' });
    expect(ids(getGroupMembers('g'))).toEqual(['b1', 'b2']);
    expect(ids(expandToGroups([el('b1')]))).toEqual(['b1', 'b2']);
  });

  test('a member left alone on its canvas is no group there', () => {
    el('a2').remove();

    expect(getOutermostGroupId(el('a1'))).toBeNull();
    expect(ids(expandToGroups([el('a1')]))).toEqual(['a1']);
  });

  test('regrouping a singleton prevents overlapping selections on return and after reload', () => {
    setGroupIds(el('a2'), []);
    el('layerB').setAttribute('data-lock', 'true');
    [el('a1'), el('a2')].forEach((member) => enterGroup(member, 'new'));
    el('layerB').removeAttribute('data-canvas-id');
    document.body.innerHTML = el('svgcontent').outerHTML;

    for (const id of ['a1', 'a2', 'b1', 'b2']) {
      const selected = expandToGroups([el(id)]);

      expect(ids(selected)).toEqual(id.startsWith('a') ? ['a1', 'a2'] : ['b1', 'b2']);
      expect(getWholeGroupId(selected)).toBe(id.startsWith('a') ? 'new' : 'g');
    }
  });

  test('ungrouping keeps a split nested group local and transfers the parent angle', () => {
    for (const id of ['a1', 'a2', 'b1', 'b2']) {
      setGroupIds(el(id), ['g', 'inner']);
      el(id).setAttribute('data-group-angles', '30 5');
    }

    const replacements = getSplitGroupReplacements();

    getGroupMembers('g').forEach((member) => leaveGroup(member, 'g', replacements));
    el('layerB').removeAttribute('data-canvas-id');
    expect(ids(expandToGroups([el('a1')]))).toEqual(['a1', 'a2']);
    expect(el('a2').getAttribute('data-group-angles')).toBe('35');
    expect(getGroupIds(el('b1'))).toEqual(['g', 'inner']);
  });

  test('rotating the temporary group isolates its angle and records both previous attributes', () => {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    group.setAttribute('data-tempgroup', 'true');
    el('svgcontent').append(group);
    group.append(el('a1'), el('a2'));

    const changes = rotateWholeGroups(Array.from(group.children), 30);

    expect(changes).toEqual(['a1', 'a2'].map((id) => ({ elem: el(id), oldAngles: null, oldIds: 'g' })));
    el('layerB').removeAttribute('data-canvas-id');
    expect(ids(getGroupMembers('g'))).toEqual(['b1', 'b2']);
    expect(getSelectedGroupAngle(group)).toBe(30);
    group.append(el('a1'));
    expect(getSelectedGroupAngle(group)).toBe(30);
    rotateWholeGroups(Array.from(group.children), -30);
    expect(getSelectedGroupAngle(group)).toBe(0);
  });

  test('the parts are one group again once their layers share a canvas', () => {
    el('layerB').removeAttribute('data-canvas-id');

    expect(ids(getGroupMembers('g'))).toEqual(['a1', 'a2', 'b1', 'b2']);
  });
});

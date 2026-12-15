jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

// cloneLayers against a real DOM, for the group ids of the copies. layer-helper.spec.ts covers
// the functions that need no canvas.
const mockBatch = () => ({ addSubCommand: jest.fn(), isEmpty: () => false });
const mockFindLayer = (name: string) =>
  Array.from(document.querySelectorAll('g.layer')).find((layer) => layer.querySelector('title')?.textContent === name);

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  createLayer: (name: string) => {
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');

    layer.classList.add('layer');
    title.textContent = name;
    layer.appendChild(title);
    document.getElementById('svgcontent')!.appendChild(layer);

    return { getGroup: () => layer, getName: () => name, setColor: jest.fn() };
  },
  getAllLayerNames: () => Array.from(document.querySelectorAll('g.layer > title')).map((title) => title.textContent),
  getLayerElementByName: (name: string) => mockFindLayer(name),
  hasLayer: (name: string) => Boolean(mockFindLayer(name)),
  identifyLayers: jest.fn(),
  // one canvas here, so a display name is taken when a layer has it
  isLayerNameTaken: (name: string) => Boolean(mockFindLayer(name)),
}));
jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/svgedit/history/history', () => ({
  ...jest.requireActual('@core/app/svgedit/history/history'),
  BatchCommand: jest.fn(() => mockBatch()),
}));
jest.mock('@core/app/svgedit/history/HistoryCommandFactory', () => ({ createBatchCommand: () => mockBatch() }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/svgedit/operations/clipboard', () => ({ handlePastedRef: jest.fn() }));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/app/svgedit/stl/sync', () => ({ createClonedStlObjects: () => [], syncStlObjectsWithDom: jest.fn() }));
jest.mock('@core/helpers/color/updateLayerColor', () => jest.fn());
jest.mock('@core/helpers/color/updateLayerColorFilter', () => jest.fn());
jest.mock('@core/helpers/layer/layer-config-helper', () => ({ cloneLayerConfig: jest.fn() }));
jest.mock('@core/helpers/layer/moveToLayer', () => ({ moveSelectedToLayer: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (value: unknown) => void) =>
    cb({
      Canvas: {
        getCurrentDrawing: () => ({
          copyElem: (source: Element) => {
            const copy = source.cloneNode(true) as Element;

            copy.id = `${source.id}-copy`;

            return copy;
          },
        }),
      },
    }),
}));
jest.mock('./deleteLayer', () => ({ deleteLayerByName: jest.fn() }));

const mockUnlinkInstanceGroup = jest.fn();

jest.mock('@core/app/svgedit/symbolDef/unlinkSymbol', () => ({
  unlinkInstanceGroup: (...args: any[]) => mockUnlinkInstanceGroup(...args),
}));

import { expandToGroups, getGroupIds } from '@core/app/svgedit/group/crossLayerGroup';

import { cloneLayers } from './layer-helper';

const el = (id: string) => document.getElementById(id)!;
const groupOf = (id: string) =>
  expandToGroups([el(id)])
    .map((elem) => elem.id)
    .sort();

describe('cloneLayers with cross-layer groups', () => {
  beforeEach(() => {
    // a + b are the group "in"; a + b + c are the group "out" around it
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer"><title>A</title><rect id="a" data-group-ids="out in" /></g>
        <g class="layer"><title>B</title><rect id="b" data-group-ids="out in" /></g>
        <g class="layer"><title>C</title><rect id="c" data-group-ids="out" /></g>
      </svg>`;
  });

  test('remaps references to a later layer and leaves external definitions alone', () => {
    el('a').setAttribute('clip-path', 'url(#b)');
    el('a').setAttribute('style', "mask: url('#b'); fill: url(#shared)");
    el('a').setAttribute('href', '#b');
    el('a').setAttribute('stroke', '#bbb');
    cloneLayers(['A', 'B']);
    el('b').remove();

    const copy = el('a-copy');

    expect(copy.getAttribute('clip-path')).toBe('url(#b-copy)');
    expect(copy.getAttribute('style')).toBe('mask: url(#b-copy); fill: url(#shared)');
    expect(copy.getAttribute('stroke')).toBe('#bbb');
    expect(copy.getAttribute('href')).toBe('#b-copy');
    expect(el('b-copy')).not.toBeNull();
    expect(el('a').getAttribute('clip-path')).toBe('url(#b)');
  });

  test('the copies of all the layers form their own group, with the nesting kept', () => {
    cloneLayers(['A', 'B', 'C']);

    expect(groupOf('a-copy')).toEqual(['a-copy', 'b-copy', 'c-copy']);
    expect(groupOf('a')).toEqual(['a', 'b', 'c']);

    const [out, inner] = getGroupIds(el('a-copy'));

    expect(getGroupIds(el('b-copy'))).toEqual([out, inner]);
    expect(getGroupIds(el('c-copy'))).toEqual([out]);
    expect([out, inner]).not.toContain('out');
    expect([out, inner]).not.toContain('in');
  });

  test('the copies of some of the layers keep the group between themselves only', () => {
    cloneLayers(['A', 'B']);

    expect(groupOf('a-copy')).toEqual(['a-copy', 'b-copy']);
    expect(groupOf('c')).toEqual(['a', 'b', 'c']);
  });

  test('the copy of one layer is in no group', () => {
    cloneLayers(['A']);

    expect(groupOf('a-copy')).toEqual(['a-copy']);
    expect(groupOf('a')).toEqual(['a', 'b', 'c']);
  });
});

describe('cloneLayers with symbol instances', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer"><title>A</title>
          <g id="part-a" data-symbol-instance="i1" data-symbol-ref="def-a" data-group-ids="xg_i1"><rect id="ra" /></g>
          <g id="wrap"><g id="nested" data-symbol-instance="i2" data-symbol-ref="def-a"><rect id="rn" /></g></g>
          <rect id="plain" />
        </g>
        <g class="layer"><title>B</title>
          <g id="part-b" data-symbol-instance="i1" data-symbol-ref="def-a" data-group-ids="xg_i1"><rect id="rb" /></g>
        </g>
      </svg>`;
  });

  // the copy of a nested element keeps its id in this spec's copyElem, so the copies are told
  // apart from the originals by the layer they are on
  const layerOf = (elem: Element) => elem.closest('g.layer')!.querySelector('title')!.textContent;

  test('the copied instances are unlinked, also inside a group, and the originals are left alone', () => {
    cloneLayers(['A']);

    const unlinked = mockUnlinkInstanceGroup.mock.calls.map(([group]) => group as Element);

    expect(unlinked).toHaveLength(2);
    expect(unlinked.map(layerOf)).toEqual(['A copy', 'A copy']);
    expect(unlinked.map((group) => group.getAttribute('data-symbol-instance'))).toEqual(['i1', 'i2']);
    expect(unlinked).not.toContain(el('part-a'));
    expect(unlinked).not.toContain(el('part-b'));
  });

  test('the copied parts of a multi-layer instance form a group of their own', () => {
    cloneLayers(['A', 'B']);

    expect(mockUnlinkInstanceGroup).toHaveBeenCalledTimes(3);
    expect(groupOf('part-a-copy')).toEqual(['part-a-copy', 'part-b-copy']);
    expect(groupOf('part-a')).toEqual(['part-a', 'part-b']);
    expect(getGroupIds(el('part-a-copy'))).not.toContain('xg_i1');
  });
});

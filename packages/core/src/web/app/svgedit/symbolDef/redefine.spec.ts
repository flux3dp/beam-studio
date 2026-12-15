jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (name: string) =>
    Array.from(document.querySelectorAll('#svgcontent > g.layer')).find(
      (layer) => layer.querySelector(':scope > title')?.textContent === name,
    ) ?? null,
}));

const mockOpenSteppingProgress = jest.fn();
const mockUpdate = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openSteppingProgress: (...args: any[]) => mockOpenSteppingProgress(...args),
  popById: (...args: any[]) => mockPopById(...args),
  update: (...args: any[]) => mockUpdate(...args),
}));

let mockIdCount = 0;

// the temp group of a multi-selection, as SelectionManager.ungroupTempGroup takes it apart: every
// member goes back to the layer it was taken from
const mockUngroupAllTempGroup = jest.fn(() => {
  document.querySelectorAll('[data-tempgroup="true"]').forEach((tempGroup) => {
    Array.from(tempGroup.children).forEach((member) => {
      const layer = Array.from(document.querySelectorAll('#svgcontent > g.layer')).find(
        (item) => item.querySelector(':scope > title')?.textContent === member.getAttribute('data-original-layer'),
      )!;

      member.removeAttribute('data-original-layer');
      layer.appendChild(member);
    });
    tempGroup.remove();
  });
});

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  ungroupAllTempGroup: () => mockUngroupAllTempGroup(),
}));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) =>
    cb({
      Canvas: {
        getCurrentDrawing: () => ({
          copyElem: (elem: Element) => {
            const copy = elem.cloneNode(true) as Element;

            mockIdCount += 1;
            copy.id = `copy_${mockIdCount}`;

            return copy;
          },
        }),
        getNextId: () => {
          mockIdCount += 1;

          return `next_${mockIdCount}`;
        },
      },
    }),
}));

import history from '@core/app/svgedit/history/history';

import { getGroupsOfInstance } from './getters';
import { getInstancesOf, rebuildInstances, redefineSymbol } from './redefine';

const NS_SVG = 'http://www.w3.org/2000/svg';
const byId = (id: string) => document.getElementById(id)!;
const layerNamesOf = (parts: Element[]) =>
  parts.map((part) => part.closest('g.layer')!.querySelector(':scope > title')!.textContent);

const makeDefLayerGroup = (layerName: string, markup: string): SVGGElement => {
  const group = document.createElementNS(NS_SVG, 'g') as SVGGElement;

  group.setAttribute('data-symbol-layer', layerName);
  group.innerHTML = markup;

  return group;
};

describe('redefine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIdCount = 0;
    window.svgedit.transformlist = {
      getTransformList: () => ({ numberOfItems: 0 }),
      removeElementFromListMap: jest.fn(),
    } as any;
    window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 } as any;
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol id="s1" data-symbol-def="def-a">
            <g id="old-cut-group" data-symbol-layer="Cut"><rect id="d-cut" /></g>
          </symbol>
          <symbol id="s2" data-symbol-def="def-b">
            <g data-symbol-layer="Cut"><rect /></g>
          </symbol>
        </defs></svg>
        <svg id="svgcontent">
          <g class="layer"><title>Cut</title>
            <g id="a1" data-symbol-instance="i1" data-symbol-ref="def-a"><rect /></g>
            <g id="a2" data-symbol-instance="i2" data-symbol-ref="def-a"><rect /></g>
            <g id="b1" data-symbol-instance="i3" data-symbol-ref="def-b"><rect /></g>
          </g>
          <g class="layer"><title>Engrave</title>
            <g id="a1-engrave" data-symbol-instance="i1" data-symbol-ref="def-a"><path /></g>
          </g>
        </svg>
      </svg>`;
  });

  test('getInstancesOf groups the parts by instance id', () => {
    expect(getInstancesOf('def-a').map((parts) => parts.map((part) => part.id))).toEqual([
      ['a1', 'a1-engrave'],
      ['a2'],
    ]);
    expect(getInstancesOf('def-b').map((parts) => parts.map((part) => part.id))).toEqual([['b1']]);
    expect(getInstancesOf('missing')).toEqual([]);
  });

  test('rebuildInstances syncs every instance of the definition with its layers', async () => {
    const batchCmd = new history.BatchCommand();

    await expect(rebuildInstances(byId('s1') as any, batchCmd)).resolves.toBe(2);

    // def-a has only Cut: the Engrave part of i1 is removed
    expect(layerNamesOf(getGroupsOfInstance('i1'))).toEqual(['Cut']);
    expect(layerNamesOf(getGroupsOfInstance('i2'))).toEqual(['Cut']);
    expect(getGroupsOfInstance('i3')[0]).toBe(byId('b1'));
    expect(mockOpenSteppingProgress).not.toHaveBeenCalled();
  });

  test('rebuildInstances shows a progress bar above 20 instances', async () => {
    const layer = byId('a2').parentElement!;

    for (let i = 0; i < 20; i += 1) {
      const group = document.createElementNS(NS_SVG, 'g');

      group.setAttribute('data-symbol-instance', `many-${i}`);
      group.setAttribute('data-symbol-ref', 'def-a');
      layer.appendChild(group);
    }

    await expect(rebuildInstances(byId('s1') as any, new history.BatchCommand())).resolves.toBe(22);
    expect(mockOpenSteppingProgress).toHaveBeenCalledWith(expect.objectContaining({ id: 'symbol-apply' }));
    expect(mockUpdate).toHaveBeenCalledWith('symbol-apply', { percentage: 0 });
    expect(mockPopById).toHaveBeenCalledWith('symbol-apply');
  });

  test('redefineSymbol replaces the definition layer groups and rebuilds the instances, undoable', async () => {
    const def = byId('s1') as any;
    const oldGroup = byId('old-cut-group');
    const oldA2 = byId('a2');
    const newCut = makeDefLayerGroup('Cut', '<circle id="n-cut" data-group-ids="xg_pasted" />');
    const newEngrave = makeDefLayerGroup(
      'Engrave',
      '<g id="n-engrave" data-group-ids="xg_a xg_b" data-group-angles="10 0"><path /></g>',
    );

    newEngrave.setAttribute('data-group-ids', 'xg_self');

    const batchCmd = new history.BatchCommand();
    const count = await redefineSymbol(def, [newCut, newEngrave], batchCmd);

    expect(count).toBe(2);
    expect(oldGroup.isConnected).toBe(false);
    expect(Array.from(def.children)).toEqual([newCut, newEngrave]);
    expect(def.querySelectorAll('[data-group-ids], [data-group-angles]')).toHaveLength(0);

    const i1 = getGroupsOfInstance('i1');
    const i2 = getGroupsOfInstance('i2');

    expect(layerNamesOf(i1)).toEqual(['Cut', 'Engrave']);
    expect(layerNamesOf(i2)).toEqual(['Cut', 'Engrave']);
    expect(i2[0].firstElementChild!.tagName).toBe('circle');
    expect(i2[1].firstElementChild!.tagName).toBe('g');
    // the copies in the instances carry no group ids either
    expect(i2[0].querySelector('[data-group-ids]')).toBeNull();

    batchCmd.unapply();

    expect(Array.from(def.children)).toEqual([oldGroup]);
    expect(newCut.isConnected).toBe(false);
    expect(getGroupsOfInstance('i2')).toEqual([oldA2]);
    expect(oldA2.firstElementChild!.tagName).toBe('rect');
    expect(getGroupsOfInstance('i1').map((part) => part.id)).toEqual(['a1', 'a1-engrave']);
  });

  test('redefineSymbol drops the mark of the clipboard symbol the definition was pasted from, undoable', async () => {
    const def = byId('s1') as any;

    def.setAttribute('data-symbol-origin', 'def-x:1a2b');

    const batchCmd = new history.BatchCommand();

    await redefineSymbol(def, [makeDefLayerGroup('Cut', '<circle />')], batchCmd);
    expect(def.hasAttribute('data-symbol-origin')).toBe(false);

    batchCmd.unapply();
    expect(def.getAttribute('data-symbol-origin')).toBe('def-x:1a2b');
  });
});

describe('redefineSymbol with the instance selected', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIdCount = 0;
    window.svgedit.transformlist = {
      getTransformList: () => ({ numberOfItems: 0 }),
      removeElementFromListMap: jest.fn(),
    } as any;
    window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 } as any;
    // both parts of the instance are in the temp group of the selection, on the Cut layer
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol id="s1" data-symbol-def="def-a">
            <g data-symbol-layer="Cut"><rect /></g>
            <g data-symbol-layer="Engrave"><path /></g>
          </symbol>
        </defs></svg>
        <svg id="svgcontent">
          <g class="layer"><title>Cut</title>
            <g id="temp" data-tempgroup="true">
              <g id="p-cut" data-symbol-instance="i1" data-symbol-ref="def-a" data-original-layer="Cut"
                data-group-ids="xg_1"><rect /></g>
              <g id="p-engrave" data-symbol-instance="i1" data-symbol-ref="def-a" data-original-layer="Engrave"
                data-group-ids="xg_1"><path /></g>
            </g>
          </g>
          <g class="layer"><title>Engrave</title></g>
        </svg>
      </svg>`;
  });

  test('the parts leave the temp group first, so an undo puts them back on their layers', async () => {
    const batchCmd = new history.BatchCommand();

    await redefineSymbol(byId('s1') as any, [makeDefLayerGroup('Cut', '<circle />')], batchCmd);

    expect(mockUngroupAllTempGroup).toHaveBeenCalledTimes(1);
    expect(getGroupsOfInstance('i1')).toHaveLength(1);

    batchCmd.unapply();

    const restored = getGroupsOfInstance('i1');

    expect(restored.map((part) => part.id).sort()).toEqual(['p-cut', 'p-engrave']);
    expect(layerNamesOf(restored).sort()).toEqual(['Cut', 'Engrave']);
    expect(restored.every((part) => part.isConnected)).toBe(true);
  });
});

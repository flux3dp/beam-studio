jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockCreateLayer = jest.fn();
const mockResync = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  createLayer: (...args: any[]) => mockCreateLayer(...args),
  getLayerElementByName: (name: string) =>
    Array.from(document.querySelectorAll('#svgcontent > g.layer')).find(
      (layer) => layer.querySelector(':scope > title')?.textContent === name,
    ) ?? null,
  resync: () => mockResync(),
}));

const mockChangeElementCommand = jest.fn();

jest.mock('@core/app/svgedit/history/history', () => {
  const actual = jest.requireActual('@core/app/svgedit/history/history');

  class ChangeElementCommand extends actual.ChangeElementCommand {
    constructor(...args: any[]) {
      mockChangeElementCommand(...args);
      super(...args);
    }
  }

  return { ...actual.default, ChangeElementCommand };
});

let mockIdCount = 0;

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
import updateElementColor from '@core/helpers/color/updateElementColor';

import {
  copyDefLayerContent,
  getInstanceGroupId,
  getPartLayerName,
  linkInstanceParts,
  placeInstance,
  removeGroupIds,
  syncInstanceParts,
} from './instance';
import { setInstanceVtOffset } from './vtOffset';

const byId = (id: string) => document.getElementById(id)!;
const layerOf = (name: string) =>
  Array.from(document.querySelectorAll('#svgcontent > g.layer')).find(
    (layer) => layer.querySelector(':scope > title')?.textContent === name,
  ) ?? null;
const groupIdsOf = (elem: Element) => elem.getAttribute('data-group-ids')?.split(' ') ?? [];

beforeEach(() => {
  jest.clearAllMocks();
  mockIdCount = 0;
  window.svgedit.transformlist = {
    getTransformList: () => ({ numberOfItems: 0 }),
    removeElementFromListMap: jest.fn(),
  } as any;
  window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 } as any;
  mockCreateLayer.mockImplementation((name: string, { parentCmd }: any) => {
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');

    layer.setAttribute('class', 'layer');
    title.textContent = name;
    layer.appendChild(title);
    byId('svgcontent').appendChild(layer);
    parentCmd.addSubCommand(new history.InsertElementCommand(layer));

    return { getGroup: () => layer };
  });
});

test('number and CSV fields without an explicit zero offset advance on both edit and rebuild', () => {
  const part = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  part.innerHTML = '<text data-vt-type="1"/><g><text data-vt-type="3"/><text data-vt-type="2"/></g>';

  const original = part.cloneNode(true) as Element;
  const offsets = (node: Element) =>
    Array.from(node.querySelectorAll('text'), (text) => text.getAttribute('data-vt-offset'));
  const cmd = setInstanceVtOffset([part], 4)!;

  expect(offsets(part)).toEqual(['4', '4', null]);
  cmd.unapply(undefined);
  expect(offsets(part)).toEqual([null, null, null]);
  part.replaceChildren(...copyDefLayerContent(original, 4));
  expect(offsets(part)).toEqual(['4', '4', null]);
});

describe('removeGroupIds', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <svg>
        <g id="root" data-group-ids="xg_outer" data-group-angles="30">
          <rect id="plain" />
          <g id="nested" data-group-ids="xg_inner xg_outer"><path id="leaf" data-group-angles="0 0" /></g>
        </g>
      </svg>`;
  });

  test('clears the ids and angles of the element and its descendants, recording the old values', () => {
    const root = byId('root');
    const addSubCommand = jest.fn();

    removeGroupIds(root, { addSubCommand } as any);

    expect(document.querySelectorAll('[data-group-ids], [data-group-angles]')).toHaveLength(0);
    expect(addSubCommand).toHaveBeenCalledTimes(3);
    expect(mockChangeElementCommand).toHaveBeenCalledWith(root, {
      'data-group-angles': '30',
      'data-group-ids': 'xg_outer',
    });
    expect(mockChangeElementCommand).toHaveBeenCalledWith(byId('nested'), {
      'data-group-ids': 'xg_inner xg_outer',
    });
    expect(mockChangeElementCommand).toHaveBeenCalledWith(byId('leaf'), {
      'data-group-angles': '0 0',
    });
  });

  test('without a batch command it records nothing', () => {
    removeGroupIds(byId('root'));

    expect(document.querySelectorAll('[data-group-ids], [data-group-angles]')).toHaveLength(0);
    expect(mockChangeElementCommand).not.toHaveBeenCalled();
  });
});

describe('instance parts', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol id="s1" data-symbol-def="def-a">
            <g data-symbol-layer="Cut"><rect id="d-cut" /></g>
            <g data-symbol-layer="Engrave"><path id="d-engrave" /></g>
            <g data-symbol-layer="Score"><circle id="d-score" /></g>
          </symbol>
          <symbol id="s2" data-symbol-def="def-b">
            <g data-symbol-layer="Cut"><rect id="d2-cut" /></g>
            <g data-symbol-layer="Engrave"><path id="d2-engrave" /></g>
          </symbol>
        </defs></svg>
        <svg id="svgcontent">
          <g class="layer"><title>Cut</title>
            <rect id="before" />
            <g id="p-cut" data-symbol-instance="i1" data-symbol-ref="def-a" transform="matrix(1,0,0,1,10,20)"
              data-symbol-vt-offset="2"><rect id="old-cut" /></g>
            <rect id="after" />
            <g id="l1" data-symbol-instance="i2" data-symbol-ref="def-b" data-group-ids="xg_outer xg_link"></g>
            <g id="x1" data-group-ids="xg_link"></g>
          </g>
          <g class="layer"><title>Engrave</title>
            <g id="l2" data-symbol-instance="i2" data-symbol-ref="def-b" data-group-ids="xg_link"></g>
          </g>
          <g class="layer"><title>Fill</title>
            <g id="p-fill" data-symbol-instance="i1" data-symbol-ref="def-a"><rect id="old-fill" /></g>
          </g>
        </svg>
      </svg>`;
  });

  describe('getPartLayerName', () => {
    test('the title of the layer holding the part', () => {
      expect(getPartLayerName(byId('p-cut'))).toBe('Cut');
      expect(getPartLayerName(byId('p-fill'))).toBe('Fill');
    });

    test('null for an element outside any layer', () => {
      expect(getPartLayerName(document.createElementNS('http://www.w3.org/2000/svg', 'g'))).toBeNull();
    });
  });

  describe('getInstanceGroupId', () => {
    test('the shared innermost id when the parts are exactly its members', () => {
      byId('x1').removeAttribute('data-group-ids');

      expect(getInstanceGroupId([byId('l1'), byId('l2')])).toBe('xg_link');
    });

    test('null when the id has another member', () => {
      expect(getInstanceGroupId([byId('l1'), byId('l2')])).toBeNull();
    });

    test('null for one part, or parts whose innermost ids differ', () => {
      expect(getInstanceGroupId([byId('l1')])).toBeNull();
      byId('l2').setAttribute('data-group-ids', 'xg_link xg_other');
      expect(getInstanceGroupId([byId('l1'), byId('l2')])).toBeNull();
      expect(getInstanceGroupId([byId('p-cut'), byId('p-fill')])).toBeNull();
    });
  });

  describe('linkInstanceParts', () => {
    test('no-op for one part', () => {
      const batchCmd = new history.BatchCommand();

      linkInstanceParts([byId('p-cut')], batchCmd);

      expect(byId('p-cut').hasAttribute('data-group-ids')).toBe(false);
      expect(batchCmd.isEmpty()).toBe(true);
    });

    test('no-op for parts already linked', () => {
      const batchCmd = new history.BatchCommand();

      byId('x1').removeAttribute('data-group-ids');
      linkInstanceParts([byId('l1'), byId('l2')], batchCmd);

      expect(byId('l1').getAttribute('data-group-ids')).toBe('xg_outer xg_link');
      expect(byId('l2').getAttribute('data-group-ids')).toBe('xg_link');
      expect(batchCmd.isEmpty()).toBe(true);
    });

    test('appends a new innermost id to every part, undoable through the batch', () => {
      const batchCmd = new history.BatchCommand();
      const parts = [byId('l1'), byId('l2')];

      // x1 shares xg_link, so the parts are not linked by it
      linkInstanceParts(parts, batchCmd);

      const newId = groupIdsOf(parts[0]).at(-1)!;

      expect(newId).toMatch(/^xg_/);
      expect(newId).not.toBe('xg_link');
      expect(groupIdsOf(parts[0])).toEqual(['xg_outer', 'xg_link', newId]);
      expect(groupIdsOf(parts[1])).toEqual(['xg_link', newId]);
      expect(getInstanceGroupId(parts)).toBe(newId);
      expect(mockChangeElementCommand).toHaveBeenCalledTimes(2);

      batchCmd.unapply();
      expect(byId('l1').getAttribute('data-group-ids')).toBe('xg_outer xg_link');
      expect(byId('l2').getAttribute('data-group-ids')).toBe('xg_link');
    });

    test('works without a batch', () => {
      const parts = [byId('p-cut'), byId('p-fill')];

      linkInstanceParts(parts);

      expect(getInstanceGroupId(parts)).toMatch(/^xg_/);
      expect(mockChangeElementCommand).not.toHaveBeenCalled();
    });
  });

  describe('syncInstanceParts', () => {
    const sync = () => {
      const batchCmd = new history.BatchCommand();
      const result = syncInstanceParts([byId('p-cut') as any, byId('p-fill') as any], byId('s1'), batchCmd);

      return { batchCmd, result };
    };

    test('returns no part for no template', () => {
      expect(syncInstanceParts([], byId('s1'), new history.BatchCommand())).toEqual([]);
    });

    test('refills the part on an existing layer in place', () => {
      const oldCut = byId('p-cut');
      const { result } = sync();
      const [cut] = result;

      expect(cut).not.toBe(oldCut);
      expect(oldCut.isConnected).toBe(false);
      expect(cut.id).toBe('p-cut');
      expect(cut.parentElement).toBe(layerOf('Cut'));
      expect(cut.previousElementSibling?.id).toBe('before');
      expect(cut.nextElementSibling?.id).toBe('after');
      expect(cut.getAttribute('transform')).toBe('matrix(1,0,0,1,10,20)');
      expect(cut.querySelector('#old-cut')).toBeNull();
      expect(cut.children).toHaveLength(1);
      expect(cut.firstElementChild!.tagName).toBe('rect');
      expect(cut.firstElementChild!.id).toMatch(/^copy_/);
    });

    test('adds parts on layers missing from the instance, creating an absent canvas layer', () => {
      const { result } = sync();
      const [, engrave, score] = result;

      expect(engrave.parentElement).toBe(layerOf('Engrave'));
      expect(engrave.firstElementChild!.tagName).toBe('path');
      expect(mockCreateLayer).toHaveBeenCalledTimes(1);
      expect(mockCreateLayer).toHaveBeenCalledWith('Score', { parentCmd: expect.anything() });
      expect(score.parentElement).toBe(layerOf('Score'));
      expect(score.firstElementChild!.tagName).toBe('circle');
      [engrave, score].forEach((part) => {
        expect(part.id).toMatch(/^next_/);
        expect(part.getAttribute('data-symbol-instance')).toBe('i1');
        expect(part.getAttribute('data-symbol-ref')).toBe('def-a');
        expect(part.getAttribute('transform')).toBe('matrix(1,0,0,1,10,20)');
        expect(part.getAttribute('data-symbol-vt-offset')).toBe('2');
      });
    });

    test('removes parts whose layer the definition no longer has', () => {
      const oldFill = byId('p-fill');

      sync();

      expect(oldFill.isConnected).toBe(false);
      expect(layerOf('Fill')!.querySelector('[data-symbol-instance]')).toBeNull();
    });

    test('links the parts and returns them in definition layer order', () => {
      const { result } = sync();

      expect(result.map(getPartLayerName)).toEqual(['Cut', 'Engrave', 'Score']);
      expect(getInstanceGroupId(result)).toMatch(/^xg_/);
      expect(updateElementColor).toHaveBeenCalledTimes(3);
    });

    test('keeps an existing instance group id and copies it to new parts', () => {
      byId('x1').removeAttribute('data-group-ids');

      const result = syncInstanceParts(
        [byId('l1') as any, byId('l2') as any],
        // def-a: Cut and Engrave are refilled, Score is added
        byId('s1'),
        new history.BatchCommand(),
      );

      expect(result.map((part) => part.getAttribute('data-group-ids'))).toEqual([
        'xg_outer xg_link',
        'xg_link',
        'xg_outer xg_link',
      ]);
      expect(getInstanceGroupId(result)).toBe('xg_link');
    });

    test('undo through the batch restores the old parts and removes the new ones', () => {
      const oldCut = byId('p-cut');
      const oldFill = byId('p-fill');
      const { batchCmd, result } = sync();

      batchCmd.unapply();

      expect(result.every((part) => !part.isConnected)).toBe(true);
      expect(oldCut.parentElement).toBe(layerOf('Cut'));
      expect(oldCut.previousElementSibling?.id).toBe('before');
      expect(oldCut.querySelector('#old-cut')).not.toBeNull();
      expect(oldFill.parentElement).toBe(layerOf('Fill'));
      expect(layerOf('Score')).toBeNull();
      expect(oldCut.hasAttribute('data-group-ids')).toBe(false);
      expect(mockResync).toHaveBeenCalled();
    });
  });

  describe('placeInstance', () => {
    test('one part per definition layer with the transform and the instance id', () => {
      const batchCmd = new history.BatchCommand();
      const parts = placeInstance(
        byId('s2'),
        { instanceId: 'new-inst', transform: 'matrix(1,0,0,1,5,6)', vtOffset: 3 },
        batchCmd,
      );

      expect(parts.map(getPartLayerName)).toEqual(['Cut', 'Engrave']);
      parts.forEach((part) => {
        expect(part.getAttribute('data-symbol-instance')).toBe('new-inst');
        expect(part.getAttribute('data-symbol-ref')).toBe('def-b');
        expect(part.getAttribute('transform')).toBe('matrix(1,0,0,1,5,6)');
        expect(part.getAttribute('data-symbol-vt-offset')).toBe('3');
        expect(part.id).toMatch(/^next_/);
      });
      expect(parts[0].firstElementChild!.tagName).toBe('rect');
      expect(parts[1].firstElementChild!.tagName).toBe('path');
      expect(new Set(parts.map((part) => part.id)).size).toBe(2);
      expect(getInstanceGroupId(parts)).toMatch(/^xg_/);
      expect(mockCreateLayer).not.toHaveBeenCalled();

      batchCmd.unapply();
      expect(parts.every((part) => !part.isConnected)).toBe(true);
    });

    test('no vt offset attribute without an offset', () => {
      const parts = placeInstance(
        byId('s2'),
        { instanceId: 'new-inst', transform: 'matrix(1,0,0,1,0,0)' },
        new history.BatchCommand(),
      );

      expect(parts.some((part) => part.hasAttribute('data-symbol-vt-offset'))).toBe(false);
    });
  });
});

jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('../autoAlign', () => ({ collectAlignPoints: jest.fn() }));
jest.mock('../selector', () => ({
  getSelectorManager: () => ({ releaseSelector: jest.fn(), requestSelector: () => ({ show: jest.fn() }) }),
}));
jest.mock('../utils/getBBox', () => ({ getBBox: () => ({ height: 10, width: 10, x: 0, y: 0 }) }));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('../history/history', () => ({
  BatchCommand: class {
    addSubCommand = jest.fn();
    isEmpty = () => true;
  },
}));

const layerElem = (name: string) => document.getElementById(name) as unknown as SVGGElement;

jest.mock('../layer/layerManager', () => ({
  getAllLayerNames: () => ['Cut 1/8"', 'layerA'],
  getCurrentLayerElement: () => layerElem('layerA'),
  getLayerElementByName: (name: string) => layerElem(name),
  setSelectedLayers: jest.fn(),
}));

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (elem: Element) => {
    const name = elem.closest('g.layer')?.id ?? elem.getAttribute('data-original-layer');

    return name ? { elem: layerElem(name), title: name } : null;
  },
}));

import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { SelectionManager } from './SelectionManager';

const el = (id: string) => document.getElementById(id) as unknown as SVGElement;
const selectedIds = (manager: SelectionManager) => {
  const selected = manager.getSelectedElements();
  const elems = manager.isMultiSelecting ? Array.from(selected[0].children) : selected;

  return elems.map((e) => e.id).sort();
};

describe('SelectionManager with cross-layer groups', () => {
  let manager: SelectionManager;

  beforeEach(() => {
    // group xg = {a1, b1}; a2 and a3 are ungrouped
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer" id="layerA">
          <rect id="a1" data-group-ids="xg" /><rect id="a2" /><rect id="a3" />
        </g>
        <g class="layer" id="layerB"><rect id="b1" data-group-ids="xg" /></g>
      </svg>`;

    manager = new SelectionManager();
    manager.init(
      {
        addCommandToHistory: jest.fn(),
        addSvgElementFromJson: ({ attr }: { attr: Record<string, unknown> }) => {
          const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');

          Object.entries(attr).forEach(([key, value]) => g.setAttribute(key, String(value)));

          return g;
        },
        call: jest.fn(),
        getNextId: () => 'temp',
        pushGroupProperties: () => null,
        selectorManager: { requestSelector: () => ({ resize: jest.fn() }) },
      } as unknown as ISVGCanvas,
      { updateContextPanel: jest.fn() } as unknown as ISVGEditor,
    );
  });

  test('multiSelect brings in the rest of the group', () => {
    manager.multiSelect([el('a1')]);

    expect(manager.isMultiSelecting).toBe(true);
    expect(selectedIds(manager)).toEqual(['a1', 'b1']);

    manager.clearSelection();
    expect(el('a1').parentElement!.id).toBe('layerA');
    expect(el('b1').parentElement!.id).toBe('layerB');
  });

  test('matches literal layer names when recoloring and reordering a selection', () => {
    const name = 'Cut 1/8"';

    el('layerB').id = name;
    manager.multiSelect([el('a1')]);
    expect(manager.getElementsFromTempGroupByLayer(name)).toEqual([el('b1')]);
    manager.sortTempGroupByLayer();
    expect(el('temp').firstElementChild).toBe(el('b1'));
  });

  test('a member of a locked layer comes along', () => {
    el('layerB').setAttribute('data-lock', 'true');
    manager.multiSelect([el('a1')]);

    expect(manager.isMultiSelecting).toBe(true);
    expect(selectedIds(manager)).toEqual(['a1', 'b1']);

    manager.clearSelection();
    expect(el('b1').parentElement!.id).toBe('layerB');
  });

  test('returning from a temporary selection preserves authored visibility on each layer', () => {
    el('layerB').setAttribute('display', 'none');
    el('a1').setAttribute('visibility', 'hidden');
    el('b1').setAttribute('visibility', 'visible');
    manager.multiSelect([el('a1')]);
    expect(el('b1').getAttribute('visibility')).toBe('hidden');
    manager.clearSelection();
    expect(el('a1').getAttribute('visibility')).toBe('hidden');
    expect(el('b1').getAttribute('visibility')).toBe('visible');
  });

  test('a member of a hidden layer comes along invisibly and is restored afterwards', () => {
    el('layerB').setAttribute('display', 'none');
    manager.multiSelect([el('a1')]);

    expect(selectedIds(manager)).toEqual(['a1', 'b1']);
    expect(el('b1').getAttribute('visibility')).toBe('hidden');
    expect(el('a1').hasAttribute('visibility')).toBe(false);

    manager.clearSelection();
    expect(el('b1').hasAttribute('visibility')).toBe(false);
    expect(el('b1').parentElement!.id).toBe('layerB');
  });

  test('removing a member removes its whole group from the selection', () => {
    manager.multiSelect([el('a1'), el('a2'), el('a3')]);
    expect(selectedIds(manager)).toEqual(['a1', 'a2', 'a3', 'b1']);

    manager.removeFromTempGroup(el('b1'));

    expect(selectedIds(manager)).toEqual(['a2', 'a3']);
    expect(el('a1').parentElement!.id).toBe('layerA');
    expect(el('b1').parentElement!.id).toBe('layerB');
  });

  test('removing a member when the group is all that is selected clears the selection', () => {
    manager.multiSelect([el('a1')]);
    manager.removeFromTempGroup(el('a1'));

    expect(manager.getSelectedElements()).toEqual([]);
    expect(manager.isMultiSelecting).toBe(false);
    expect(el('b1').parentElement!.id).toBe('layerB');
  });

  test('taking a group out of the selection keeps the stacking order of neighbouring members', () => {
    const extra = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    extra.id = 'b2';
    el('layerB').appendChild(extra);
    el('a2').setAttribute('data-group-ids', 'xg');
    manager.multiSelect([el('a1'), extra]);
    // the clicked member comes first in what expandToGroups returns
    manager.removeFromTempGroup(el('b1'));
    manager.clearSelection();

    expect(Array.from(el('layerA').children).map((child) => child.id)).toEqual(['a1', 'a2', 'a3']);
  });
});

const mockGetSelectedElements = jest.fn();
const mockMultiSelect = jest.fn();
const mockSelectOnly = jest.fn();

jest.mock('../selection', () => ({
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
  multiSelect: (...args: any[]) => mockMultiSelect(...args),
  selectOnly: (...args: any[]) => mockSelectOnly(...args),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('../history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

const mockSetCurrentLayer = jest.fn();

jest.mock('../layer/layerManager', () => ({
  setCurrentLayer: (...args: any[]) => mockSetCurrentLayer(...args),
}));

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (elem: Element) => {
    const layer = elem.closest('g.layer');

    return layer ? { elem: layer, title: layer.id } : null;
  },
  sortLayerNamesByPosition: (names: string[]) => names,
}));

const mockDisassembleUse = jest.fn();

jest.mock(
  '../operations/disassembleUse',
  () =>
    (...args: any[]) =>
      mockDisassembleUse(...args),
);

const mockUngroupElement = jest.fn();

jest.mock('./ungroup', () => ({
  ungroupElement: (...args: any[]) => mockUngroupElement(...args),
}));

jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockAddSvgElementFromJson = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) =>
    cb({
      Canvas: {
        addSvgElementFromJson: (...args: any[]) => mockAddSvgElementFromJson(...args),
        getNextId: () => 'new-g',
      },
    }),
}));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { BatchCommand } from '@core/app/svgedit/history/history';

import { expandToGroups } from './crossLayerGroup';
import { groupSelectedElements, ungroupSelectedElement } from './group';

const el = (id: string) => document.getElementById(id) as unknown as SVGElement;
const groupIds = (id: string) => el(id).getAttribute('data-group-ids');

describe('group', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.svgedit.transformlist = {
      getTransformList: () => ({ numberOfItems: 0 }),
      removeElementFromListMap: jest.fn(),
    };
    window.svgedit.utilities = {
      ...window.svgedit.utilities,
      getRotationAngleFromTransformList: () => 0,
    };
    document.body.innerHTML = `
      <svg id="svgcontent">
        <g class="layer" id="layerA"><rect id="a1" /><rect id="a2" /></g>
        <g class="layer" id="layerB"><rect id="b1" /><rect id="b2" /></g>
      </svg>`;
    mockAddSvgElementFromJson.mockImplementation(() => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');

      el('layerA').appendChild(g);

      return g;
    });
  });

  describe('groupSelectedElements', () => {
    test('same layer: wraps the elements in a <g>', () => {
      mockGetSelectedElements.mockReturnValue([el('a1'), el('a2')]);

      const res = groupSelectedElements();

      expect(res!.group.tagName).toBe('g');
      expect(el('a1').parentNode).toBe(res!.group);
      expect(el('a2').parentNode).toBe(res!.group);
      expect(groupIds('a1')).toBeNull();
      expect(mockSelectOnly).toHaveBeenCalledWith([res!.group], true);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });

    test('several layers: every element keeps its layer and gets the same id', () => {
      mockGetSelectedElements.mockReturnValue([el('a1'), el('b1')]);

      groupSelectedElements();

      expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();
      expect(el('a1').parentNode).toBe(el('layerA'));
      expect(el('b1').parentNode).toBe(el('layerB'));
      expect(groupIds('a1')).toMatch(/^xg_\w+$/);
      expect(groupIds('b1')).toBe(groupIds('a1'));
      expect(mockMultiSelect).toHaveBeenCalledWith([el('a1'), el('b1')]);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockAddCommandToHistory.mock.calls[0][0].elements()).toHaveLength(2);
    });

    test('grouping a cross-layer group again nests it, also for members that are not selected', () => {
      ['a1', 'b1'].forEach((id) => el(id).setAttribute('data-group-ids', 'inner'));
      // b1 is not in the selection, but it is a member of a selected group
      mockGetSelectedElements.mockReturnValue([el('a1'), el('a2')]);

      groupSelectedElements();

      expect(mockAddSvgElementFromJson).not.toHaveBeenCalled();

      const outer = groupIds('a2')!;

      expect(groupIds('a1')).toBe(`${outer} inner`);
      expect(groupIds('b1')).toBe(`${outer} inner`);
    });

    test('undo and redo restore both nesting and angles after grouping one part of a split group', () => {
      const previous = useCanvasesStore.getState();

      useCanvasesStore.setState({
        activeCanvasId: 'c0',
        canvases: [
          { id: 'c0', name: 'Front' },
          { id: 'back', name: 'Back' },
        ],
      });

      try {
        el('layerB').setAttribute('data-canvas-id', 'back');
        for (const id of ['a1', 'b1']) {
          el(id).setAttribute('data-group-ids', 'split');
          el(id).setAttribute('data-group-angles', '25');
        }

        mockGetSelectedElements.mockReturnValue([el('a1'), el('a2')]);

        const { command } = groupSelectedElements()!;
        const edited = groupIds('a1');

        expect(edited).not.toContain('split');
        expect(el('a1').getAttribute('data-group-angles')).toBe('0 25');
        command.unapply(undefined);
        expect(groupIds('a1')).toBe('split');
        expect(groupIds('a2')).toBeNull();
        expect(el('a1').getAttribute('data-group-angles')).toBe('25');
        command.apply(undefined);
        expect(groupIds('a1')).toBe(edited);
        expect(el('a1').getAttribute('data-group-angles')).toBe('0 25');
        el('layerB').removeAttribute('data-canvas-id');
        expect(expandToGroups([el('b1')])).toEqual([el('b1')]);
        expect(expandToGroups([el('a1')])).toEqual([el('a1'), el('a2')]);
      } finally {
        useCanvasesStore.setState(previous);
      }
    });

    test('intoOneLayer wraps elements of several layers in a <g>', () => {
      mockGetSelectedElements.mockReturnValue([el('a1'), el('b1')]);

      const res = groupSelectedElements(true, { intoOneLayer: true });

      expect(res!.group.tagName).toBe('g');
      expect(el('b1').parentNode).toBe(res!.group);
      expect(groupIds('a1')).toBeNull();
    });

    test('as a sub command it does not touch the history', () => {
      mockGetSelectedElements.mockReturnValue([el('a1'), el('b1')]);

      const res = groupSelectedElements(true);

      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(res!.command).toBeInstanceOf(BatchCommand);
    });
  });

  describe('ungroupSelectedElement', () => {
    test('a <g> goes through ungroupElement', () => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const batchCmd = new BatchCommand();

      batchCmd.addSubCommand(new BatchCommand());
      mockGetSelectedElements.mockReturnValue([g]);
      mockUngroupElement.mockReturnValue({ batchCmd, children: [el('a1')] });

      ungroupSelectedElement();

      expect(mockUngroupElement).toHaveBeenCalledWith(g);
      expect(mockMultiSelect).toHaveBeenCalledWith([el('a1')]);
      expect(mockAddCommandToHistory).toHaveBeenCalledWith(batchCmd);
    });

    test('a <use> is disassembled', () => {
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');

      mockGetSelectedElements.mockReturnValue([use]);
      ungroupSelectedElement();

      expect(mockDisassembleUse).toHaveBeenCalledWith([use]);
      expect(mockUngroupElement).not.toHaveBeenCalled();
    });

    test('a cross-layer group loses its outer id only', () => {
      el('a1').setAttribute('data-group-ids', 'outer inner');
      el('b1').setAttribute('data-group-ids', 'outer inner');
      el('a2').setAttribute('data-group-ids', 'outer');
      el('b2').setAttribute('data-group-ids', 'outer');
      mockGetSelectedElements.mockReturnValue([el('a1'), el('a2'), el('b1'), el('b2')]);

      ungroupSelectedElement();

      expect(mockUngroupElement).not.toHaveBeenCalled();
      expect(groupIds('a1')).toBe('inner');
      expect(groupIds('b1')).toBe('inner');
      expect(groupIds('a2')).toBeNull();
      expect(groupIds('b2')).toBeNull();
      expect(mockMultiSelect).toHaveBeenCalledWith([el('a1'), el('a2'), el('b1'), el('b2')]);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
    });

    test('part of a cross-layer group is not ungrouped', () => {
      ['a1', 'a2', 'b1'].forEach((id) => el(id).setAttribute('data-group-ids', 'outer'));
      mockGetSelectedElements.mockReturnValue([el('a1'), el('a2')]);
      mockUngroupElement.mockReturnValue(null);

      ungroupSelectedElement();

      expect(groupIds('a1')).toBe('outer');
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });
  });
});

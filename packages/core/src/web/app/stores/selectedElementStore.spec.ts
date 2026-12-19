const mockIsFitText = jest.fn();
const mockIsParamsLabel = jest.fn();

jest.mock('@core/app/svgedit/text/textedit/getters', () => ({
  isFitText: mockIsFitText,
  isParamsLabel: mockIsParamsLabel,
}));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  ...jest.requireActual('@core/helpers/addOn/innerEngraving'),
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

import type { StlObject } from '@core/app/stores/stlStore';
import { useStlStore } from '@core/app/stores/stlStore';

import { getDerivedData, keepFocusDuring, useSelectedElementStore } from './selectedElementStore';

const makeElem = (tagName: string, attrs: Record<string, string> = {}): Element => {
  const ns = 'http://www.w3.org/2000/svg';
  const el = document.createElementNS(ns, tagName);

  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));

  return el;
};

describe('selectedElementStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsFitText.mockReturnValue(false);
    mockIsParamsLabel.mockReturnValue(false);
    mockIsInnerEngravingActive.mockReturnValue(false);
    useStlStore.setState({ objects: {} });
  });

  describe('defaults', () => {
    it('should default to no selection with all capability flags off', () => {
      const state = useSelectedElementStore.getState();

      expect(state.selectedElement).toBeNull();
      expect(state.nodeType).toBe('no_selection');
      expect(state.nodeCategory).toBe('no_selection');
      expect(state.canGroup).toBe(false);
      expect(state.canUngroup).toBe(false);
      expect(state.canUngroupOrDisassemble).toBe(false);
    });
  });

  describe('getDerivedData', () => {
    it('should return the default (no-selection) data for null', () => {
      expect(getDerivedData(null)).toEqual({
        canConvertToSymbol: false,
        canGroup: false,
        canUngroup: false,
        canUngroupOrDisassemble: false,
        isCrossLayerGroup: false,
        nodeCategory: 'no_selection',
        nodeType: 'no_selection',
      });
    });

    it('should classify a temp group as multi_select and groupable', () => {
      const data = getDerivedData(makeElem('g', { 'data-tempgroup': 'true' }));

      expect(data.nodeType).toBe('multi_select');
      expect(data.nodeCategory).toBe('multi_select');
      expect(data.canGroup).toBe(true);
      expect(data.canUngroup).toBe(false);
    });

    it('should offer ungroup when the multi-selection is exactly one cross-layer group', () => {
      document.body.innerHTML = `
        <svg id="svgcontent">
          <g id="temp" data-tempgroup="true">
            <rect data-group-ids="xg" />
            <image data-group-ids="xg" />
            <rect data-imageborder="true" />
          </g>
        </svg>`;

      const tempGroup = document.getElementById('temp')!;
      const data = getDerivedData(tempGroup);

      expect(data.nodeType).toBe('multi_select');
      expect(data.canGroup).toBe(false);
      expect(data.canUngroup).toBe(true);
      expect(data.canUngroupOrDisassemble).toBe(true);
      expect(data.isCrossLayerGroup).toBe(true);

      // one more selected object: this is a new group in the making
      tempGroup.appendChild(makeElem('rect'));

      const dataWithExtra = getDerivedData(tempGroup);

      expect(dataWithExtra.canGroup).toBe(true);
      expect(dataWithExtra.canUngroup).toBe(false);
    });

    it('should classify a temp group of all parts of one instance as symbol_instance', () => {
      document.body.innerHTML = `
        <svg id="svgcontent">
          <g id="temp" data-tempgroup="true">
            <g data-symbol-instance="i1" data-symbol-ref="def-a" data-group-ids="xg_i1" />
            <g data-symbol-instance="i1" data-symbol-ref="def-a" data-group-ids="xg_i1" />
            <rect data-imageborder="true" />
          </g>
        </svg>`;

      const data = getDerivedData(document.getElementById('temp')!);

      expect(data.nodeType).toBe('symbol_instance');
      expect(data.nodeCategory).toBe('symbol_instance');
      expect(data.canGroup).toBe(false);
      expect(data.canUngroup).toBe(false);
      expect(data.canUngroupOrDisassemble).toBe(true);
      expect(data.isCrossLayerGroup).toBe(false);
      expect(data.canConvertToSymbol).toBe(false);
    });

    it('should keep a temp group holding part of an instance a multi_select', () => {
      document.body.innerHTML = `
        <svg id="svgcontent">
          <g class="layer"><title>Engrave</title>
            <g data-symbol-instance="i1" data-symbol-ref="def-a" />
          </g>
          <g id="temp" data-tempgroup="true">
            <g data-symbol-instance="i1" data-symbol-ref="def-a" />
          </g>
        </svg>`;

      expect(getDerivedData(document.getElementById('temp')!).nodeType).toBe('multi_select');
    });

    it('should classify a single instance group as symbol_instance', () => {
      const data = getDerivedData(makeElem('g', { 'data-symbol-instance': 'i1', 'data-symbol-ref': 'def-a' }));

      expect(data.nodeType).toBe('symbol_instance');
      expect(data.canGroup).toBe(false);
      expect(data.canUngroup).toBe(false);
      expect(data.canUngroupOrDisassemble).toBe(true);
    });

    it('should offer Convert to Symbol unless inner engraving is active', () => {
      const rect = makeElem('rect');

      expect(getDerivedData(rect).canConvertToSymbol).toBe(true);

      mockIsInnerEngravingActive.mockReturnValue(true);

      expect(getDerivedData(rect).canConvertToSymbol).toBe(false);
      expect(getDerivedData(makeElem('g', { 'data-tempgroup': 'true' })).canConvertToSymbol).toBe(false);
    });

    it('should map a real group to ungroupable but not groupable', () => {
      const data = getDerivedData(makeElem('g'));

      expect(data.nodeType).toBe('g');
      expect(data.canGroup).toBe(false);
      expect(data.canUngroup).toBe(true);
      expect(data.canUngroupOrDisassemble).toBe(true);
    });

    it('should only classify a 3D projection as stl when its runtime object was loaded', () => {
      const projection = makeElem('rect', { 'data-stl': '1', id: 'mesh' });

      expect(getDerivedData(projection)).toMatchObject({ nodeCategory: 'shape', nodeType: 'rect' });

      useStlStore.setState({ objects: { mesh: { id: 'mesh' } as StlObject } });

      expect(getDerivedData(projection)).toMatchObject({ nodeCategory: 'stl', nodeType: 'stl' });
    });

    it('should classify several loaded 3D objects as stl_multi, which cannot be grouped', () => {
      const first = makeElem('rect', { 'data-stl': '1', id: 'a' });
      const second = makeElem('rect', { 'data-stl': '1', id: 'b' });

      useStlStore.setState({ objects: { a: { id: 'a' } as StlObject, b: { id: 'b' } as StlObject } });

      expect(getDerivedData(first, [first, second])).toMatchObject({
        canGroup: false,
        nodeCategory: 'stl_multi',
        nodeType: 'stl_multi',
      });
      // one of them not loaded: not a 3D multi-selection
      useStlStore.setState({ objects: { a: { id: 'a' } as StlObject } });
      expect(getDerivedData(first, [first, second]).nodeType).toBe('stl');
    });

    it.each([
      ['rect', 'shape'],
      ['ellipse', 'shape'],
      ['line', 'shape'],
      ['polygon', 'shape'],
    ])('should map shape tag %s to nodeCategory %s and allow grouping', (tag, category) => {
      const data = getDerivedData(makeElem(tag));

      expect(data.nodeType).toBe(tag);
      expect(data.nodeCategory).toBe(category);
      expect(data.canGroup).toBe(true);
      expect(data.canUngroup).toBe(false);
    });

    it('should treat data-textpath-g as text_path (not groupable)', () => {
      const data = getDerivedData(makeElem('g', { 'data-textpath-g': '1' }));

      expect(data.nodeType).toBe('text_path');
      expect(data.canGroup).toBe(false);
    });

    it('should treat fit_text (via isFitText) as text category', () => {
      mockIsFitText.mockReturnValue(true);

      const data = getDerivedData(makeElem('text'));

      expect(data.nodeType).toBe('fit_text');
      expect(data.nodeCategory).toBe('text');
      expect(data.canGroup).toBe(true);
    });

    it('should treat params_label (via isParamsLabel) as text category', () => {
      mockIsParamsLabel.mockReturnValue(true);

      const data = getDerivedData(makeElem('text'));

      expect(data.nodeType).toBe('params_label');
      expect(data.nodeCategory).toBe('text');
      expect(data.canGroup).toBe(true);
    });

    it('should treat data-pass-through as pass_through_object (not groupable)', () => {
      const data = getDerivedData(makeElem('g', { 'data-pass-through': 'true' }));

      expect(data.nodeType).toBe('pass_through_object');
      expect(data.canGroup).toBe(false);
    });

    it('should classify a use element with data-svg as svg -> use category, disassemblable', () => {
      const data = getDerivedData(makeElem('use', { 'data-svg': 'true' }));

      expect(data.nodeType).toBe('svg');
      expect(data.nodeCategory).toBe('use');
      expect(data.canUngroup).toBe(false);
      expect(data.canUngroupOrDisassemble).toBe(true);
    });

    it('should classify a use element with data-dxf as dxf -> use category, disassemblable', () => {
      const data = getDerivedData(makeElem('use', { 'data-dxf': 'true' }));

      expect(data.nodeType).toBe('dxf');
      expect(data.nodeCategory).toBe('use');
      expect(data.canUngroupOrDisassemble).toBe(true);
    });

    it('should classify a bare use element as use -> use category', () => {
      const data = getDerivedData(makeElem('use'));

      expect(data.nodeType).toBe('use');
      expect(data.nodeCategory).toBe('use');
      expect(data.canUngroupOrDisassemble).toBe(true);
    });
  });

  describe('setSelectedElement', () => {
    it('should store the element and merge in its derived data', () => {
      const rect = makeElem('rect');

      useSelectedElementStore.getState().setSelectedElement(rect);

      const state = useSelectedElementStore.getState();

      expect(state.selectedElement).toBe(rect);
      expect(state.nodeType).toBe('rect');
      expect(state.nodeCategory).toBe('shape');
      expect(state.canGroup).toBe(true);
    });

    it('should reset derived data back to defaults when cleared with null', () => {
      useSelectedElementStore.getState().setSelectedElement(makeElem('rect'));
      useSelectedElementStore.getState().setSelectedElement(null);

      const state = useSelectedElementStore.getState();

      expect(state.selectedElement).toBeNull();
      expect(state.nodeType).toBe('no_selection');
      expect(state.canGroup).toBe(false);
    });
  });

  describe('refreshState', () => {
    it('should recompute derived data from the current selectedElement', () => {
      const rect = makeElem('rect');

      // seed the element without going through setSelectedElement's derived merge
      useSelectedElementStore.setState({ selectedElement: rect });
      // stale derived flags: no_selection defaults still in place
      expect(useSelectedElementStore.getState().nodeType).toBe('no_selection');

      useSelectedElementStore.getState().refreshState();

      expect(useSelectedElementStore.getState().nodeType).toBe('rect');
      expect(useSelectedElementStore.getState().canGroup).toBe(true);
    });
  });

  describe('selection subscriber', () => {
    it('should blur the active element when the selected element changes', () => {
      const input = document.createElement('input');

      document.body.appendChild(input);
      input.focus();
      expect(document.activeElement).toBe(input);

      const blurSpy = jest.spyOn(input, 'blur');

      useSelectedElementStore.getState().setSelectedElement(makeElem('rect'));

      expect(blurSpy).toHaveBeenCalledTimes(1);

      input.remove();
    });

    it('keeps a dialog field focused when a preview replaces the selected object', () => {
      const dialog = document.createElement('div');
      const input = document.createElement('input');

      dialog.setAttribute('role', 'dialog');
      dialog.appendChild(input);
      document.body.appendChild(dialog);
      input.focus();

      try {
        const { setSelectedElement } = useSelectedElementStore.getState();

        setSelectedElement(makeElem('image'));
        setSelectedElement(null);
        setSelectedElement(makeElem('use'));
        expect(input).toHaveFocus();
      } finally {
        dialog.remove();
      }
    });

    it('should leave focus where it is for a change made in keepFocusDuring, and only for that one', () => {
      const canvas = document.createElement('div');

      canvas.tabIndex = 0;
      document.body.appendChild(canvas);
      canvas.focus();

      keepFocusDuring(() => useSelectedElementStore.getState().setSelectedElement(makeElem('rect')));
      expect(document.activeElement).toBe(canvas);

      useSelectedElementStore.getState().setSelectedElement(makeElem('ellipse'));
      expect(document.activeElement).not.toBe(canvas);

      canvas.remove();
    });

    it('should stop keeping focus even when the change throws', () => {
      expect(() =>
        keepFocusDuring(() => {
          throw new Error('failed');
        }),
      ).toThrow('failed');

      const input = document.createElement('input');

      document.body.appendChild(input);
      input.focus();
      useSelectedElementStore.getState().setSelectedElement(makeElem('rect'));
      expect(document.activeElement).not.toBe(input);
      input.remove();
    });
  });
});

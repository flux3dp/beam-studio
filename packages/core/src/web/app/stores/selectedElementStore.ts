import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

import { useStlStore } from '@core/app/stores/stlStore';
import { isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { getWholeGroupId } from '@core/app/svgedit/group/crossLayerGroup';
import { is3dProjection } from '@core/app/svgedit/stl/getters';
import { isSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import { getSelectedInstanceParts, isSymbolInstance } from '@core/app/svgedit/symbolDef/getters';
import { isFitText, isParamsLabel } from '@core/app/svgedit/text/textedit/getters';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import type { ILang } from '@core/interfaces/ILang';

type CanvasNodeType = keyof ILang['topbar']['tag_names'];

const categoryOverride = {
  dxf: 'use',
  ellipse: 'shape',
  fit_text: 'text',
  line: 'shape',
  params_label: 'text',
  pass_through_object: 'g',
  polygon: 'shape',
  rect: 'shape',
  svg: 'use',
} as const satisfies Partial<Record<CanvasNodeType, string>>;

type CanvasNodeCategory =
  | (typeof categoryOverride)[keyof typeof categoryOverride]
  | Exclude<CanvasNodeType, keyof typeof categoryOverride>;

export interface DerivedData {
  /** whether "Convert to Symbol" is offered for the selection (docs/prd/symbol.md §4.1 S1) */
  canConvertToSymbol: boolean;
  canGroup: boolean;
  canUngroup: boolean;
  canUngroupOrDisassemble: boolean;
  /** The selection is exactly one cross-layer group: a multi_select that is titled as a group. */
  isCrossLayerGroup: boolean;
  nodeCategory: CanvasNodeCategory;
  nodeType: CanvasNodeType;
}

interface SelectedElementStoreState {
  refreshState: () => void;
  selectedElement: Element | null;
  /** Every selected element. Only inner engraving has more than one here: 2D gathers a
   *  multi-selection into its temporary group, which is then the one `selectedElement`. */
  selectedElements: Element[];
  setSelectedElement: (element: Element | null, elements?: Element[]) => void;
}

const defaultElementState: DerivedData = {
  canConvertToSymbol: false,
  canGroup: false,
  canUngroup: false,
  canUngroupOrDisassemble: false,
  isCrossLayerGroup: false,
  nodeCategory: 'no_selection',
  nodeType: 'no_selection',
};

const isStlObject = (elem: Element): boolean =>
  is3dProjection(elem) && Boolean(useStlStore.getState().objects[elem.id]);

const getNodeType = (
  elem: Element | null,
  elements: Element[],
): { nodeCategory: CanvasNodeCategory; nodeType: CanvasNodeType } => {
  let nodeType: CanvasNodeType = 'no_selection';

  if (elem) {
    if (elements.length > 1 && elements.every(isStlObject)) {
      // several 3D objects are selected side by side, without a temporary group (see SelectionManager)
      nodeType = 'stl_multi';
    } else if (elem.getAttribute('data-tempgroup') === 'true') {
      // the parts of an instance on several layers are one object (docs/prd/symbol.md §5.4)
      nodeType = getSelectedInstanceParts(elem) ? 'symbol_instance' : 'multi_select';
    } else {
      if (elem.getAttribute('data-textpath-g')) {
        nodeType = 'text_path';
      } else if (isParamsLabel(elem)) {
        nodeType = 'params_label';
      } else if (isFitText(elem)) {
        nodeType = 'fit_text';
      } else if (elem.getAttribute('data-pass-through')) {
        nodeType = 'pass_through_object';
      } else if (isSymbolInstance(elem)) {
        nodeType = 'symbol_instance';
      } else if (isStlObject(elem)) {
        nodeType = 'stl';
      } else if (isBitmapUse(elem)) {
        nodeType = 'image';
      } else if (elem.tagName.toLowerCase() !== 'use') {
        nodeType = elem.tagName.toLowerCase() as CanvasNodeType;
      } else if (elem.getAttribute('data-svg') === 'true') {
        nodeType = 'svg';
      } else if (elem.getAttribute('data-dxf') === 'true') {
        nodeType = 'dxf';
      } else {
        nodeType = 'use';
      }
    }
  }

  const nodeCategory: CanvasNodeCategory = (categoryOverride as any)[nodeType] || nodeType;

  return { nodeCategory, nodeType };
};

export const getDerivedData = (
  selectedElement: Element | null,
  selectedElements: Element[] = selectedElement ? [selectedElement] : [],
): DerivedData => {
  const state: DerivedData = { ...defaultElementState };

  if (!selectedElement) return state;

  const { nodeCategory, nodeType } = getNodeType(selectedElement, selectedElements);

  state.nodeCategory = nodeCategory;
  state.nodeType = nodeType;

  state.canGroup = !['g', 'pass_through_object', 'stl', 'stl_multi', 'symbol_instance', 'text_path'].includes(nodeType);
  state.canUngroup = nodeType === 'g';

  if (nodeType === 'multi_select') {
    // a multi-selection that is exactly one cross-layer group is ungrouped, not grouped again
    const members = Array.from(selectedElement.children).filter((child) => !child.hasAttribute('data-imageborder'));

    if (getWholeGroupId(members)) {
      state.canGroup = false;
      state.canUngroup = true;
      state.isCrossLayerGroup = true;
    }
  }

  // like <use>, an instance is unlinked from the edit menu and the shortcut, not from the panel
  // button or the context menu, which follow canUngroup (docs/prd/symbol.md §5.4)
  state.canUngroupOrDisassemble = state.canUngroup || nodeCategory === 'use' || nodeType === 'symbol_instance';
  // whether the button is offered; whether this selection qualifies is getConvertBlockReason's call
  // a symbol cannot be made while one is edited (docs/prd/symbol.md §5.6)
  // nor in an inner engraving document (§4.1 S1)
  state.canConvertToSymbol =
    !isSymbolEditing() &&
    !isInnerEngravingActive() &&
    !['no_selection', 'stl', 'stl_multi', 'symbol_instance'].includes(nodeType);

  return state;
};

export const useSelectedElementStore = create(
  subscribeWithSelector<DerivedData & SelectedElementStoreState>((set, get) => ({
    refreshState: () => {
      set(getDerivedData(get().selectedElement, get().selectedElements));
    },
    selectedElement: null,
    selectedElements: [],
    setSelectedElement: (element: Element | null, elements: Element[] = element ? [element] : []) => {
      set({ selectedElement: element, selectedElements: elements, ...getDerivedData(element, elements) });
    },
    ...getDerivedData(null),
  })),
);

let isFocusKept = false;

/**
 * Run a selection change that must leave keyboard focus where it is: a shape added from the
 * keyboard on the canvas stays selected with focus on the canvas.
 */
export const keepFocusDuring = (change: () => void): void => {
  isFocusKept = true;

  try {
    change();
  } finally {
    isFocusKept = false;
  }
};

useSelectedElementStore.subscribe(
  (state) => state.selectedElement,
  () => {
    const active = document.activeElement;

    // Previewing an operation can update the canvas selection on each keystroke.
    // Blurring the dialog field here commits partial numbers and loses the next key.
    if (!isFocusKept && active instanceof HTMLElement && !active.closest('[role="dialog"]')) active.blur();
  },
);

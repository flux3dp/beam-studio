jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/layer/layer-helper', () => ({
  getObjectLayer: (elem: Element) => {
    const layer = elem.closest('g.layer');

    return layer ? { elem: layer } : null;
  },
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBoxFromElements: () => ({ height: 40, width: 100, x: 50, y: 80 }),
}));

const mockMoveElements = jest.fn();

jest.mock('@core/app/svgedit/operations/move', () => ({
  moveElements: (...args: any[]) => mockMoveElements(...args),
}));

const mockGetPromptValue = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  getPromptValue: (...args: any[]) => mockGetPromptValue(...args),
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

const mockGetSelectedElements = jest.fn();
const mockSelectOnly = jest.fn();
const mockMultiSelect = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
  multiSelect: (...args: any[]) => mockMultiSelect(...args),
  selectOnly: (...args: any[]) => mockSelectOnly(...args),
}));

const mockSelectInstanceParts = jest.fn();

jest.mock('./fileSymbols', () => ({
  selectInstanceParts: (...args: any[]) => mockSelectInstanceParts(...args),
}));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

let mockUuidCount = 0;

jest.mock('uuid', () => ({
  v4: () => {
    mockUuidCount += 1;

    return `uuid-${mockUuidCount}`;
  },
}));

let mockIdCount = 0;
const mockCall = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) =>
    cb({
      Canvas: {
        call: (...args: any[]) => mockCall(...args),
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

import updateElementColor from '@core/helpers/color/updateElementColor';
import i18n from '@core/helpers/i18n';

import {
  convertElementsToSymbol,
  convertSelectedToSymbol,
  getConvertBlockMessage,
  getDefaultSymbolName,
  getUniqueSymbolName,
} from './convertToSymbol';
import { getInstanceGroupId } from './instance';

const byId = (id: string) => document.getElementById(id)!;

describe('convertToSymbol', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIdCount = 0;
    mockUuidCount = 0;
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockMoveElements.mockReturnValue(null);
    window.svgedit.transformlist = {
      getTransformList: () => ({ numberOfItems: 0 }),
      removeElementFromListMap: jest.fn(),
    } as any;
    window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 } as any;
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol data-symbol-def="def-x" data-symbol-name="Symbol 1"></symbol>
          <symbol data-symbol-def="def-y" data-symbol-name="Logo"></symbol>
          <symbol data-symbol-def="def-z" data-symbol-name="Logo 2"></symbol>
        </defs></svg>
        <svg id="svgcontent">
          <g class="layer"><title>Cut</title>
            <rect id="r1" data-group-ids="xg_old" />
            <rect id="other" />
            <rect id="r2" />
          </g>
          <g class="layer"><title>Engrave</title>
            <path id="p1" data-group-ids="xg_old" data-group-angles="15" />
          </g>
        </svg>
      </svg>`;
  });

  describe('names', () => {
    test('getDefaultSymbolName takes the smallest free number', () => {
      expect(getDefaultSymbolName()).toBe('Symbol 2');
    });

    test('getUniqueSymbolName keeps a free name and numbers a used one from 2', () => {
      expect(getUniqueSymbolName('Badge')).toBe('Badge');
      expect(getUniqueSymbolName('Symbol 1')).toBe('Symbol 1 2');
      expect(getUniqueSymbolName('Logo')).toBe('Logo 3');
    });
  });

  describe('convertElementsToSymbol', () => {
    test('elements on one layer: one definition layer group and one part', () => {
      const r1 = byId('r1');
      const r2 = byId('r2');
      const res = convertElementsToSymbol([r2, r1], 'Badge')!;
      const { def, instance, parts } = res;

      expect(parts).toEqual([instance]);
      expect(instance.getAttribute('data-symbol-instance')).toBe('uuid-2');
      expect(instance.getAttribute('data-symbol-ref')).toBe('uuid-1');
      expect(instance.getAttribute('transform')).toBe('matrix(1,0,0,1,100,100)');
      // the part takes the place of the last element, holding the elements in document order
      expect(instance.parentElement!.querySelector('title')!.textContent).toBe('Cut');
      expect(instance.previousElementSibling!.id).toBe('other');
      expect(Array.from(instance.children)).toEqual([r1, r2]);

      expect(def.getAttribute('data-symbol-def')).toBe('uuid-1');
      expect(def.getAttribute('data-symbol-name')).toBe('Badge');
      expect(def.getAttribute('data-symbol-version')).toBe('1');
      expect(def.parentElement!.tagName).toBe('defs');
      expect(def.children).toHaveLength(1);
      expect(def.children[0].getAttribute('data-symbol-layer')).toBe('Cut');
      expect(Array.from(def.children[0].children).map((child) => child.tagName)).toEqual(['rect', 'rect']);

      expect(mockMoveElements).toHaveBeenCalledWith([-100, -100], [-100, -100], [r1, r2], false, true);
      expect(getInstanceGroupId(parts)).toBeNull();
      expect(instance.hasAttribute('data-group-ids')).toBe(false);
    });

    test('elements on two layers: one group and one part per layer, linked', () => {
      const p1 = byId('p1');
      const r1 = byId('r1');
      // selection order differs from the stacking order of the layers
      const { def, parts } = convertElementsToSymbol([p1, r1], 'Duo')!;

      expect(parts.map((part) => part.parentElement!.querySelector('title')!.textContent)).toEqual(['Cut', 'Engrave']);
      expect(Array.from(def.children).map((group) => group.getAttribute('data-symbol-layer'))).toEqual([
        'Cut',
        'Engrave',
      ]);
      expect(parts[0].firstElementChild).toBe(r1);
      expect(parts[1].firstElementChild).toBe(p1);
      parts.forEach((part) => {
        expect(part.getAttribute('data-symbol-instance')).toBe('uuid-2');
        expect(part.getAttribute('transform')).toBe('matrix(1,0,0,1,100,100)');
      });
      expect(new Set(parts.map((part) => part.id)).size).toBe(2);

      // the parts share an innermost cross-layer group id
      const groupId = getInstanceGroupId(parts);

      expect(groupId).toMatch(/^xg_/);
      expect(groupId).not.toBe('xg_old');

      // the old group ids left the elements and are not in the definition
      expect(r1.hasAttribute('data-group-ids')).toBe(false);
      expect(p1.hasAttribute('data-group-angles')).toBe(false);
      expect(def.querySelectorAll('[data-group-ids], [data-group-angles]')).toHaveLength(0);
      expect(mockMoveElements).toHaveBeenCalledTimes(2);
      expect(mockMoveElements).toHaveBeenCalledWith([-100], [-100], [p1], false, true);
    });

    test('undo puts the elements back and removes the definition and the parts', () => {
      const r1 = byId('r1');
      const p1 = byId('p1');
      const { cmd, def, parts } = convertElementsToSymbol([r1, p1], 'Duo')!;

      cmd.unapply();

      expect(def.isConnected).toBe(false);
      expect(parts.every((part) => !part.isConnected)).toBe(true);
      expect(r1.parentElement!.querySelector('title')!.textContent).toBe('Cut');
      expect(r1.getAttribute('data-group-ids')).toBe('xg_old');
      expect(p1.getAttribute('data-group-ids')).toBe('xg_old');
      expect(p1.getAttribute('data-group-angles')).toBe('15');
    });

    test('returns null when the elements are blocked', () => {
      mockIsInnerEngravingActive.mockReturnValue(true);

      expect(convertElementsToSymbol([byId('r1')], 'Badge')).toBeNull();
      expect(byId('r1').parentElement!.classList.contains('layer')).toBe(true);
    });
  });

  describe('convertSelectedToSymbol', () => {
    test('blocked in inner engraving: tells why, keeps the selection, asks for no name', async () => {
      mockIsInnerEngravingActive.mockReturnValue(true);
      mockGetSelectedElements.mockReturnValue([byId('r1')]);

      expect(getConvertBlockMessage([byId('r1')])).toBe(i18n.lang.symbol.disabled_inner_engraving);

      await convertSelectedToSymbol();

      expect(mockGetPromptValue).not.toHaveBeenCalled();
      expect(mockSelectOnly).toHaveBeenCalledWith([byId('r1')], true);
      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
    });

    test('a cancelled prompt keeps the selection', async () => {
      mockGetSelectedElements.mockReturnValue([byId('r1')]);
      mockGetPromptValue.mockResolvedValue(null);

      await convertSelectedToSymbol();

      expect(mockGetPromptValue).toHaveBeenCalledWith({
        caption: i18n.lang.symbol.name_caption,
        defaultValue: 'Symbol 2',
      });
      expect(mockSelectOnly).toHaveBeenCalledWith([byId('r1')], true);
      expect(document.querySelectorAll('[data-symbol-instance]')).toHaveLength(0);
    });

    test('converts with a unique name, records history and selects the parts', async () => {
      mockGetSelectedElements.mockReturnValue([byId('r1'), null]);
      mockGetPromptValue.mockResolvedValue(' Logo ');

      await convertSelectedToSymbol();

      const def = document.querySelector('symbol[data-symbol-def="uuid-1"]')!;
      const parts = Array.from(document.querySelectorAll('[data-symbol-instance="uuid-2"]'));

      expect(def.getAttribute('data-symbol-name')).toBe('Logo 3');
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockSelectInstanceParts).toHaveBeenCalledWith(parts);
      expect(mockCall).toHaveBeenCalledWith('changed', parts);
    });

    test('undo reselects all originals and redo selects the instance without recoloring the same layer', async () => {
      const originals = [byId('r1'), byId('r2')];

      originals[0].setAttribute('stroke-width', '35');
      originals[1].setAttribute('fill-opacity', '0.25');
      mockGetSelectedElements.mockReturnValue(originals);
      mockGetPromptValue.mockResolvedValue('Plate');

      await convertSelectedToSymbol();

      const [command] = mockAddCommandToHistory.mock.calls[0];
      const part = document.querySelector('[data-symbol-instance]');

      expect(updateElementColor).not.toHaveBeenCalled();
      expect(part?.firstElementChild).toHaveAttribute('stroke-width', '35');
      command.unapply();
      expect(mockMultiSelect).toHaveBeenCalledWith(originals);
      expect(originals[1]).toHaveAttribute('fill-opacity', '0.25');
      expect(part).not.toBeInTheDocument();
      command.apply();
      expect(mockSelectInstanceParts).toHaveBeenCalledTimes(2);
      expect(mockSelectInstanceParts).toHaveBeenLastCalledWith([part]);
      expect(part).toBeInTheDocument();
    });

    test('an empty name falls back to the default name', async () => {
      mockGetSelectedElements.mockReturnValue([byId('r1')]);
      mockGetPromptValue.mockResolvedValue('  ');

      await convertSelectedToSymbol();

      expect(document.querySelector('symbol[data-symbol-def="uuid-1"]')!.getAttribute('data-symbol-name')).toBe(
        'Symbol 2',
      );
    });
  });
});

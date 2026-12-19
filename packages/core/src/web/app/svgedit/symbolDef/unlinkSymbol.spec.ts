const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args: any[]) => mockAddCommandToHistory(...args),
}));

const mockGetSelectedElements = jest.fn();
const mockMultiSelect = jest.fn();
const mockSelectOnly = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: (...args: any[]) => mockGetSelectedElements(...args),
  multiSelect: (...args: any[]) => mockMultiSelect(...args),
  selectOnly: (...args: any[]) => mockSelectOnly(...args),
}));

const mockRecalculateDimensions = jest.fn();
const mockSetStartTransform = jest.fn();

jest.mock('@core/app/svgedit/transform/recalculate', () => ({
  recalculateDimensions: (...args: any[]) => mockRecalculateDimensions(...args),
  setStartTransform: (...args: any[]) => mockSetStartTransform(...args),
}));

const mockSetRotationAngle = jest.fn();

jest.mock('@core/app/svgedit/transform/rotation', () => ({
  getRotationAngle: () => 0,
  setRotationAngle: (...args: any[]) => mockSetRotationAngle(...args),
}));

/** Fake transform lists: jsdom has none. A `translate(x, y)` attribute gives one translate item. */
const mockLists = new Map<Element, any>();

jest.mock('@core/app/svgedit/transform/transformlist', () => ({
  getTransformList: (elem: Element) => {
    if (!mockLists.has(elem)) {
      const match = elem.getAttribute('transform')?.match(/translate\(([-\d.]+)[ ,]+([-\d.]+)\)/);
      const items = match
        ? [{ matrix: { a: 1, b: 0, c: 0, d: 1, e: Number(match[1]), f: Number(match[2]) }, type: 2 }]
        : [];

      mockLists.set(elem, {
        appendItem: jest.fn((item) => items.push(item)),
        clear: jest.fn(() => items.splice(0)),
        getItem: (i: number) => items[i],
        insertItemBefore: (item: (typeof items)[number], index: number) => items.splice(index, 0, item),
        items,
        get numberOfItems() {
          return items.length;
        },
      });
    }

    return mockLists.get(elem);
  },
}));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: jest.fn() }));

const mockCall = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) => cb({ Canvas: { call: (...args: any[]) => mockCall(...args) } }),
}));

import { stripInstanceAttributes, unlinkAllInstancesOf, unlinkInstances, unlinkSelectedSymbols } from './unlinkSymbol';

const byId = (id: string) => document.getElementById(id)!;
const isInstance = (id: string) => byId(id).hasAttribute('data-symbol-instance');

/** A matrix of a 2D affine transform, enough for the multiply the unlink does */
const makeMatrix = (a = 1, b = 0, c = 0, d = 1, e = 0, f = 0): any => ({
  a,
  b,
  c,
  d,
  e,
  f,
  multiply: (m: any) =>
    makeMatrix(
      a * m.a + c * m.b,
      b * m.a + d * m.b,
      a * m.c + c * m.d,
      b * m.c + d * m.d,
      a * m.e + c * m.f + e,
      b * m.e + d * m.f + f,
    ),
});

describe('unlinkSymbol', () => {
  beforeAll(() => {
    if (typeof (global as any).SVGTransform === 'undefined') {
      (global as any).SVGTransform = { SVG_TRANSFORM_ROTATE: 4, SVG_TRANSFORM_TRANSLATE: 2 };
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockLists.clear();
    mockRecalculateDimensions.mockReturnValue(null);
    window.svgedit.transformlist = {
      getTransformList: () => ({ numberOfItems: 0 }),
      removeElementFromListMap: jest.fn(),
    } as any;
    window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 } as any;
    window.svgedit.math = {
      isIdentity: (m: any) => m.a === 1 && m.b === 0 && m.c === 0 && m.d === 1 && m.e === 0 && m.f === 0,
    } as any;
    document.body.innerHTML = `
      <svg id="svgroot">
        <svg id="svgcontent">
          <g class="layer"><title>Cut</title>
            <g id="u1" data-symbol-instance="i1" data-symbol-ref="def-a" data-symbol-vt-offset="2"
              data-group-ids="xg_i1" transform="translate(10,20)"><rect id="u1-rect" /></g>
            <g id="u3" data-symbol-instance="i2" data-symbol-ref="def-a"><rect /></g>
            <g id="b1" data-symbol-instance="i3" data-symbol-ref="def-b"><rect /></g>
            <rect id="plain" />
          </g>
          <g class="layer"><title>Engrave</title>
            <g id="u2" data-symbol-instance="i1" data-symbol-ref="def-a" data-group-ids="xg_i1"><path /></g>
          </g>
        </svg>
      </svg>`;

    const svgroot = byId('svgroot') as any;

    svgroot.createSVGMatrix = () => makeMatrix();
    svgroot.createSVGTransform = () => {
      const transform: any = { setTranslate: jest.fn((x, y) => Object.assign(transform, { x, y })) };

      return transform;
    };
  });

  test('stripInstanceAttributes removes the link attributes only', () => {
    const group = byId('u1');

    group.setAttribute('data-symbol-slot', 'x');
    stripInstanceAttributes(group);

    ['data-symbol-instance', 'data-symbol-ref', 'data-symbol-vt-offset', 'data-symbol-slot'].forEach((attr) =>
      expect(group.hasAttribute(attr)).toBe(false),
    );
    expect(group.getAttribute('data-group-ids')).toBe('xg_i1');
    expect(group.getAttribute('transform')).toBe('translate(10,20)');
  });

  describe('unlinkInstances', () => {
    test('null when no instance is among the elements', () => {
      expect(unlinkInstances([byId('plain')])).toBeNull();
      expect(unlinkInstances([])).toBeNull();
    });

    test('unlinks every part of each selected instance and keeps their group ids', () => {
      const cmd = unlinkInstances([byId('u1'), byId('plain')])!;

      expect(cmd.isEmpty()).toBe(false);
      expect(isInstance('u1')).toBe(false);
      expect(isInstance('u2')).toBe(false);
      expect(byId('u1').hasAttribute('data-symbol-vt-offset')).toBe(false);
      expect(byId('u1').getAttribute('data-group-ids')).toBe('xg_i1');
      expect(byId('u2').getAttribute('data-group-ids')).toBe('xg_i1');
      // other instances stay linked
      expect(isInstance('u3')).toBe(true);
      expect(isInstance('b1')).toBe(true);
    });

    test('a translate is pushed into the children and the group transform removed', () => {
      unlinkInstances([byId('u1')]);

      const childList = mockLists.get(byId('u1-rect'));

      expect(childList.appendItem).toHaveBeenCalledTimes(1);
      expect(childList.items[0].setTranslate).toHaveBeenCalledWith(10, 20);
      expect(mockRecalculateDimensions).toHaveBeenCalledWith(byId('u1-rect'));
      expect(mockSetStartTransform).toHaveBeenLastCalledWith(null);
      expect(byId('u1').hasAttribute('transform')).toBe(false);
      expect(mockSetRotationAngle).not.toHaveBeenCalled();
    });

    test('places the parent translation before the existing child transform', () => {
      const child = byId('u1-rect');

      child.setAttribute('transform', 'translate(7 3)');
      unlinkInstances([byId('u1')]);

      const { items } = mockLists.get(child);

      expect(items[0].setTranslate).toHaveBeenCalledWith(10, 20);
      expect(items[1].matrix).toMatchObject({ e: 7, f: 3 });
    });

    test('a part without transform keeps its children as they are', () => {
      unlinkInstances([byId('u3')]);

      expect(isInstance('u3')).toBe(false);
      expect(mockRecalculateDimensions).not.toHaveBeenCalled();
      expect(byId('u3').hasAttribute('transform')).toBe(false);
    });

    test('undo restores a child transform that recalculateDimensions kept as written without a command', () => {
      const child = byId('u1-rect');

      child.setAttribute('transform', 'rotate(30,5,5)');
      // the [R][M] of a rotated group: left on the element, nothing returned
      mockRecalculateDimensions.mockImplementation((elem: Element) => {
        elem.setAttribute('transform', 'rotate(30,15,25) matrix(1,0,0,1,10,20)');

        return null;
      });

      const cmd = unlinkInstances([byId('u1')])!;

      expect(child.getAttribute('transform')).toBe('rotate(30,15,25) matrix(1,0,0,1,10,20)');

      cmd.unapply();
      expect(child.getAttribute('transform')).toBe('rotate(30,5,5)');
      expect(byId('u1').getAttribute('transform')).toBe('translate(10,20)');

      cmd.apply();
      expect(child.getAttribute('transform')).toBe('rotate(30,15,25) matrix(1,0,0,1,10,20)');
      expect(byId('u1').hasAttribute('transform')).toBe(false);
    });

    test('a child transform recorded by recalculateDimensions is not recorded twice', () => {
      const recorded = { apply: jest.fn(), elements: () => [], isEmpty: () => false, unapply: jest.fn() };

      mockRecalculateDimensions.mockImplementation((elem: Element) => {
        elem.setAttribute('x', '10');

        return recorded;
      });

      const cmd = unlinkInstances([byId('u1')])!;

      cmd.unapply();
      expect(recorded.unapply).toHaveBeenCalledTimes(1);
    });

    test('undo restores the link attributes and the transform', () => {
      const cmd = unlinkInstances([byId('u2')])!;

      cmd.unapply();

      expect(byId('u1').getAttribute('data-symbol-instance')).toBe('i1');
      expect(byId('u1').getAttribute('data-symbol-ref')).toBe('def-a');
      expect(byId('u1').getAttribute('data-symbol-vt-offset')).toBe('2');
      expect(byId('u1').getAttribute('transform')).toBe('translate(10,20)');
      expect(byId('u2').getAttribute('data-symbol-instance')).toBe('i1');
    });
  });

  describe('unlinkSelectedSymbols', () => {
    test('several parts are reselected with multiSelect', () => {
      const elems = [byId('u1'), byId('u2')];

      mockGetSelectedElements.mockReturnValue(elems);
      unlinkSelectedSymbols();

      expect(isInstance('u1')).toBe(false);
      expect(isInstance('u2')).toBe(false);
      expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
      expect(mockMultiSelect).toHaveBeenCalledWith(elems);
      expect(mockSelectOnly).not.toHaveBeenCalled();
      expect(mockCall).toHaveBeenCalledWith('changed', elems);
    });

    test('one part is reselected with selectOnly', () => {
      mockGetSelectedElements.mockReturnValue([byId('u3'), null]);
      unlinkSelectedSymbols();

      expect(isInstance('u3')).toBe(false);
      expect(mockSelectOnly).toHaveBeenCalledWith([byId('u3')], true);
      expect(mockMultiSelect).not.toHaveBeenCalled();
    });

    test('nothing happens without an instance in the selection', () => {
      mockGetSelectedElements.mockReturnValue([byId('plain')]);
      unlinkSelectedSymbols();

      expect(mockAddCommandToHistory).not.toHaveBeenCalled();
      expect(mockSelectOnly).not.toHaveBeenCalled();
      expect(mockCall).not.toHaveBeenCalled();
    });
  });

  describe('unlinkAllInstancesOf', () => {
    test('unlinks every instance group of the definition only', () => {
      const cmd = unlinkAllInstancesOf('def-a')!;

      expect(cmd.isEmpty()).toBe(false);
      expect(['u1', 'u2', 'u3'].some(isInstance)).toBe(false);
      expect(isInstance('b1')).toBe(true);

      cmd.unapply();
      expect(['u1', 'u2', 'u3'].every(isInstance)).toBe(true);
    });

    test('null for a definition without instances', () => {
      expect(unlinkAllInstancesOf('missing')).toBeNull();
    });
  });
});

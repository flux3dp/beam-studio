jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (name: string) =>
    Array.from(document.querySelectorAll('#svgcontent > g.layer')).find(
      (layer) => layer.querySelector('title')?.textContent === name,
    ) ?? null,
}));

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
jest.mock('./unlinkSymbol', () => ({
  stripInstanceAttributes: (group: Element) => {
    ['data-symbol-instance', 'data-symbol-ref', 'data-symbol-vt-offset', 'data-symbol-slot'].forEach((attr) =>
      group.removeAttribute(attr),
    );
  },
}));

const mockIsInnerEngravingActive = jest.fn();

jest.mock('@core/helpers/addOn/innerEngraving', () => ({
  isInnerEngravingActive: () => mockIsInnerEngravingActive(),
}));

const mockUuid = jest.fn();

jest.mock('uuid', () => ({ v4: () => mockUuid() }));

import history from '@core/app/svgedit/history/history';

import {
  completePastedInstances,
  createPasteSymbolContext,
  getPastedSymbolLayers,
  preparePastedSymbols,
} from './paste';

const parse = (markup: string): Element => {
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  holder.innerHTML = markup;

  return holder.firstElementChild!;
};

const layerOf = (elem: Element) => elem.closest('g.layer')?.querySelector('title')?.textContent;

describe('preparePastedSymbols', () => {
  beforeEach(() => {
    mockIdCount = 0;
    mockIsInnerEngravingActive.mockReturnValue(false);
    mockUuid.mockReset().mockReturnValueOnce('new-1').mockReturnValueOnce('new-2');
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol data-symbol-def="def-a">
            <g data-symbol-layer="Engrave"><rect id="d1" width="20" /><text id="d2" data-vt-offset="1" /></g>
          </symbol>
          <symbol data-symbol-def="def-b">
            <g data-symbol-layer="Cut"><rect id="b-cut" width="1" /></g>
            <g data-symbol-layer="Engrave"><rect id="b-engrave" width="2" /></g>
          </symbol>
        </defs></svg>
      </svg>
    `;
  });

  test('preflights all destination layers of nested instances before pasting', () => {
    const copy = parse('<g><g data-symbol-instance="old" data-symbol-ref="def-b" /></g>');

    expect(getPastedSymbolLayers([copy])).toEqual(new Set(['Cut', 'Engrave']));
    mockIsInnerEngravingActive.mockReturnValue(true);
    expect(getPastedSymbolLayers([copy]).size).toBe(0);
  });

  test('rebuilds an instance from the current definition and returns its layer', () => {
    const copy = parse(
      '<g data-symbol-instance="old" data-symbol-ref="def-a" data-symbol-vt-offset="3"><rect width="10" /></g>',
    );

    expect(preparePastedSymbols(copy, createPasteSymbolContext())).toBe('Engrave');
    expect(copy.getAttribute('data-symbol-instance')).toBe('new-1');
    expect(Array.from(copy.children).map((child) => child.getAttribute('width') ?? child.tagName)).toEqual([
      '20',
      'text',
    ]);
    expect(copy.querySelector('text')!.getAttribute('data-vt-offset')).toBe('4');
  });

  test('rebuilds nested instances and sends the group they are in to their layer', () => {
    const copy = parse('<g><rect /><g data-symbol-instance="old" data-symbol-ref="def-a" /></g>');

    expect(preparePastedSymbols(copy, createPasteSymbolContext())).toBe('Engrave');
    copy.firstElementChild!.remove();
    expect(copy.firstElementChild!.getAttribute('data-symbol-instance')).toBe('new-1');
    expect(copy.firstElementChild!.children).toHaveLength(2);
  });

  test('a group holding an instance of a symbol on several layers goes back to the layer it was copied from', () => {
    const copy = parse('<g data-origin-layer="Engrave"><g data-symbol-instance="old" data-symbol-ref="def-b" /></g>');

    expect(preparePastedSymbols(copy, createPasteSymbolContext())).toBe('Engrave');
    expect(copy.querySelector('rect')!.getAttribute('width')).toBe('2');
  });

  test('a group whose instances all became plain groups is pasted like any element', () => {
    const copy = parse('<g><g data-symbol-instance="old" data-symbol-ref="gone" /></g>');

    expect(preparePastedSymbols(copy, createPasteSymbolContext())).toBeNull();
  });

  test('gives the parts of one copied instance one new id, filled from the layer they were copied from', () => {
    const context = createPasteSymbolContext();
    const cut = parse('<g data-symbol-instance="old" data-symbol-ref="def-b" data-origin-layer="Cut" />');
    const engrave = parse('<g data-symbol-instance="old" data-symbol-ref="def-b" data-origin-layer="Engrave" />');
    const other = parse('<g data-symbol-instance="other" data-symbol-ref="def-b" data-origin-layer="Cut" />');

    expect(preparePastedSymbols(cut, context)).toBe('Cut');
    expect(preparePastedSymbols(engrave, context)).toBe('Engrave');
    expect(preparePastedSymbols(other, context)).toBe('Cut');
    expect(cut.getAttribute('data-symbol-instance')).toBe('new-1');
    expect(engrave.getAttribute('data-symbol-instance')).toBe('new-1');
    expect(other.getAttribute('data-symbol-instance')).toBe('new-2');
    expect(cut.firstElementChild!.getAttribute('width')).toBe('1');
    expect(engrave.firstElementChild!.getAttribute('width')).toBe('2');
  });

  test('turns an instance without definition into a plain group', () => {
    const copy = parse('<g data-symbol-instance="old" data-symbol-ref="missing"><rect /></g>');

    expect(preparePastedSymbols(copy, createPasteSymbolContext())).toBeNull();
    expect(copy.hasAttribute('data-symbol-instance')).toBe(false);
    expect(copy.hasAttribute('data-symbol-ref')).toBe(false);
    expect(copy.children).toHaveLength(1);
  });

  test('turns every instance into a plain group on the inner engraving canvas', () => {
    mockIsInnerEngravingActive.mockReturnValue(true);

    const copy = parse('<g data-symbol-instance="old" data-symbol-ref="def-a"><rect /></g>');

    expect(preparePastedSymbols(copy, createPasteSymbolContext())).toBeNull();
    expect(copy.hasAttribute('data-symbol-instance')).toBe(false);
  });

  test('leaves other elements alone', () => {
    const copy = parse('<g><rect /></g>');

    expect(preparePastedSymbols(copy, createPasteSymbolContext())).toBeNull();
    expect(copy.outerHTML).toBe('<g><rect></rect></g>');
  });
});

describe('completePastedInstances', () => {
  beforeEach(() => {
    mockIdCount = 0;
    window.svgedit.transformlist = { removeElementFromListMap: jest.fn() } as any;
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol data-symbol-def="def-b">
            <g data-symbol-layer="Cut"><rect width="1" /></g>
            <g data-symbol-layer="Engrave"><rect width="2" /></g>
          </symbol>
        </defs></svg>
        <svg id="svgcontent">
          <g class="layer"><title>Cut</title>
            <g id="p1" data-symbol-instance="i" data-symbol-ref="def-b" transform="translate(5,5)"><rect /></g>
          </g>
          <g class="layer"><title>Engrave</title></g>
        </svg>
      </svg>
    `;
  });

  test('adds the parts a pasted instance lacks and keeps the list in order', () => {
    const p1 = document.getElementById('p1')!;
    const plain = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const pasted: Element[] = [p1, plain];
    const batchCmd = new history.BatchCommand('Paste');

    completePastedInstances(pasted, batchCmd);

    expect(pasted).toHaveLength(3);
    expect(pasted[2]).toBe(plain);
    expect(pasted.slice(0, 2).map(layerOf)).toEqual(['Cut', 'Engrave']);
    expect(pasted[1].getAttribute('transform')).toBe('translate(5,5)');
    expect(pasted[1].getAttribute('data-symbol-instance')).toBe('i');
    expect(pasted[0].getAttribute('data-group-ids')).toBe(pasted[1].getAttribute('data-group-ids'));
    // the part that was there is refilled in place
    expect(p1.isConnected).toBe(false);
    expect(pasted[0].id).toBe('p1');
    expect(document.querySelectorAll('[data-symbol-instance="i"]')).toHaveLength(2);
  });

  test('leaves instances that match their definition alone', () => {
    const p1 = document.getElementById('p1')!;
    const engrave = p1.cloneNode(true) as Element;

    engrave.id = 'p2';
    document.querySelectorAll('#svgcontent > g.layer')[1].appendChild(engrave);

    const pasted: Element[] = [p1, engrave];
    const batchCmd = new history.BatchCommand('Paste');

    completePastedInstances(pasted, batchCmd);

    expect(pasted).toEqual([p1, engrave]);
    expect(batchCmd.isEmpty()).toBe(true);
  });
});

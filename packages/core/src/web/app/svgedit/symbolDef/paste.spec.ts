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
        getNextId: () => 'next_id',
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

import { preparePastedSymbols } from './paste';

const parse = (markup: string): Element => {
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  holder.innerHTML = markup;

  return holder.firstElementChild!;
};

describe('preparePastedSymbols', () => {
  beforeEach(() => {
    mockIdCount = 0;
    document.body.innerHTML = `
      <svg id="svgcanvas">
        <svg id="svg_defs"><defs>
          <symbol data-symbol-def="def-a">
            <g data-symbol-layer="Engrave"><rect id="d1" width="20" /><text id="d2" data-vt-offset="1" /></g>
          </symbol>
        </defs></svg>
      </svg>
    `;
  });

  test('rebuilds an instance from the current definition and returns its layer', () => {
    const copy = parse(
      '<g data-symbol-instance="old" data-symbol-ref="def-a" data-symbol-vt-offset="3"><rect width="10" /></g>',
    );

    expect(preparePastedSymbols(copy)).toBe('Engrave');
    expect(copy.getAttribute('data-symbol-instance')).toBe('mock-uuid-v4');
    expect(Array.from(copy.children).map((child) => child.getAttribute('width') ?? child.tagName)).toEqual([
      '20',
      'text',
    ]);
    expect(copy.querySelector('text')!.getAttribute('data-vt-offset')).toBe('4');
  });

  test('rebuilds nested instances without moving the copy to their layer', () => {
    const copy = parse('<g><g data-symbol-instance="old" data-symbol-ref="def-a" /></g>');

    expect(preparePastedSymbols(copy)).toBeNull();
    expect(copy.firstElementChild!.getAttribute('data-symbol-instance')).toBe('mock-uuid-v4');
    expect(copy.firstElementChild!.children).toHaveLength(2);
  });

  test('turns an instance without definition into a plain group', () => {
    const copy = parse('<g data-symbol-instance="old" data-symbol-ref="missing"><rect /></g>');

    expect(preparePastedSymbols(copy)).toBeNull();
    expect(copy.hasAttribute('data-symbol-instance')).toBe(false);
    expect(copy.hasAttribute('data-symbol-ref')).toBe(false);
    expect(copy.children).toHaveLength(1);
  });

  test('leaves other elements alone', () => {
    const copy = parse('<g><rect /></g>');

    expect(preparePastedSymbols(copy)).toBeNull();
    expect(copy.outerHTML).toBe('<g><rect></rect></g>');
  });
});

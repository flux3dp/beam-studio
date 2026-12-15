import { shiftVtOffsets } from './shiftVtOffsets';

const parse = (markup: string): Element[] => {
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  holder.innerHTML = markup;

  return Array.from(holder.children);
};

const offsets = (elems: Element[], attr: string): Array<[string, string]> =>
  elems
    .flatMap((elem) => [elem, ...Array.from(elem.querySelectorAll('*'))])
    .filter((elem) => elem.hasAttribute(attr))
    .map((elem) => [elem.id, elem.getAttribute(attr)!]);

describe('shiftVtOffsets', () => {
  test('moves a variable text and the variable texts inside a group', () => {
    const elems = parse(
      '<text id="t" data-vt-offset="2" /><g id="g"><text id="in" data-vt-offset="0" /><rect id="r" /></g>',
    );

    shiftVtOffsets(elems, 3);

    expect(offsets(elems, 'data-vt-offset')).toEqual([
      ['t', '5'],
      ['in', '3'],
    ]);
  });

  test('moves the offset of a symbol instance together with its texts', () => {
    const elems = parse(`
      <g id="i1" data-symbol-instance="i1" data-symbol-ref="d"><text id="t1" data-vt-offset="1" /></g>
      <g id="i2" data-symbol-instance="i2" data-symbol-ref="d" data-symbol-vt-offset="4"><text id="t2" data-vt-offset="5" /></g>
      <g id="i3" data-symbol-instance="i3" data-symbol-ref="d"><rect /></g>`);

    shiftVtOffsets(elems, 2);

    expect(offsets(elems, 'data-symbol-vt-offset')).toEqual([
      ['i1', '2'],
      ['i2', '6'],
      ['i3', '2'],
    ]);
    expect(offsets(elems, 'data-vt-offset')).toEqual([
      ['t1', '3'],
      ['t2', '7'],
    ]);
  });

  test('moves the offset of an instance inside a group, so a rebuild of the instance keeps the step', () => {
    const elems = parse(`
      <g id="g">
        <g id="i1" data-symbol-instance="i1" data-symbol-ref="d"><text id="t1" data-vt-offset="1" /></g>
        <g><g id="i2" data-symbol-instance="i2" data-symbol-ref="d" data-symbol-vt-offset="1" /></g>
        <text id="plain" data-vt-offset="0" />
      </g>`);

    shiftVtOffsets(elems, 2);

    expect(offsets(elems, 'data-symbol-vt-offset')).toEqual([
      ['i1', '2'],
      ['i2', '3'],
    ]);
    expect(offsets(elems, 'data-vt-offset')).toEqual([
      ['t1', '3'],
      ['plain', '2'],
    ]);
  });

  test('step 0 changes nothing', () => {
    const elems = parse(
      '<g id="i1" data-symbol-instance="i1" data-symbol-ref="d"><text id="t1" data-vt-offset="1" /></g>',
    );

    shiftVtOffsets(elems, 0);

    expect(offsets(elems, 'data-symbol-vt-offset')).toEqual([]);
    expect(offsets(elems, 'data-vt-offset')).toEqual([['t1', '1']]);
  });
});

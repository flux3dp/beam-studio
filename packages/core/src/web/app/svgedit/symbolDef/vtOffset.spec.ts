import history from '@core/app/svgedit/history/history';

import { hasOffsetVariableText, setInstanceVtOffset } from './vtOffset';

const parse = (markup: string): Element[] => {
  const holder = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  holder.innerHTML = markup;

  return Array.from(holder.children);
};

describe('symbol instance variable text offset', () => {
  beforeEach(() => {
    window.svgedit.transformlist = {
      getTransformList: () => ({ numberOfItems: 0 }),
      removeElementFromListMap: jest.fn(),
    } as any;
    window.svgedit.utilities = { getRotationAngleFromTransformList: () => 0 } as any;
  });

  test('hasOffsetVariableText is true for number and CSV texts only', () => {
    const [number, csv, time, none] = parse(`
      <symbol><g><text data-vt-type="1" /></g></symbol>
      <symbol><g><g><text data-vt-type="3" /></g></g></symbol>
      <symbol><g><text data-vt-type="2" /></g></symbol>
      <symbol><g><text data-vt-type="0" /><rect /></g></symbol>`);

    expect([number, csv, time, none].map(hasOffsetVariableText)).toEqual([true, true, false, false]);
  });

  test('setInstanceVtOffset moves every part and its texts by the difference, undoably', () => {
    const parts = parse(`
      <g id="p1" data-symbol-instance="i" data-symbol-vt-offset="2"><text id="t1" data-vt-offset="3" /><g><text id="t2" data-vt-offset="2" /></g></g>
      <g id="p2" data-symbol-instance="i" data-symbol-vt-offset="2"><rect /></g>`);
    const read = () => [
      parts.map((part) => part.getAttribute('data-symbol-vt-offset')),
      Array.from(parts[0].querySelectorAll('text')).map((text) => text.getAttribute('data-vt-offset')),
    ];

    const cmd = setInstanceVtOffset(parts, 5)!;

    expect(read()).toEqual([
      ['5', '5'],
      ['6', '5'],
    ]);

    cmd.unapply();
    expect(read()).toEqual([
      ['2', '2'],
      ['3', '2'],
    ]);
    expect(cmd).toBeInstanceOf(history.BatchCommand);
  });

  test('setInstanceVtOffset starts from 0 without the attribute and does nothing for the same value', () => {
    const parts = parse('<g data-symbol-instance="i"><text data-vt-offset="1" /></g>');

    expect(setInstanceVtOffset(parts, 0)).toBeNull();
    expect(setInstanceVtOffset(parts, 4)).not.toBeNull();
    expect(parts[0].getAttribute('data-symbol-vt-offset')).toBe('4');
    expect(parts[0].querySelector('text')!.getAttribute('data-vt-offset')).toBe('5');
  });
});
